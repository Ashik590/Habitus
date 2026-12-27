from decimal import Decimal, ROUND_HALF_UP
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import Date, cast, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.api.dependencies.auth import get_current_user, get_optional_current_user
from app.db.session import get_database_session
from app.api.routes.exercises import enforce_exercise_access, enforce_native_language, resolve_language_pair
from app.models.exercise import Exercise
from app.models.user import User
from app.models.user_daily_activity import ACTIVITY_TIMEZONE, UserDailyActivity
from app.models.user_exercise import UserExercise
from app.schemas.evaluation import (
    EvaluationResponse,
    FeedbackLanguage,
    GeminiEvaluation,
    SavedEvaluationResponse,
)
from app.services.gemini_evaluation import EvaluationServiceError, evaluate_audio


router = APIRouter(
    prefix="/practice/{source_code}/{target_code}/exercises",
    tags=["Evaluations"],
)

MAX_AUDIO_SIZE_BYTES = 10 * 1024 * 1024
SUPPORTED_AUDIO_TYPES = {
    "audio/aac",
    "audio/flac",
    "audio/m4a",
    "audio/mp3",
    "audio/mp4",
    "audio/mpeg",
    "audio/ogg",
    "audio/wav",
    "audio/webm",
    "audio/x-m4a",
}


def calculate_overall_score(evaluation: GeminiEvaluation) -> Decimal:
    if not evaluation.is_valid_response:
        return Decimal("0.00")
    weighted = (
        Decimal("0.35") * Decimal(evaluation.accuracy_score)
        + Decimal("0.20") * Decimal(evaluation.grammar_score)
        + Decimal("0.30") * Decimal(evaluation.naturalness_score)
        + Decimal("0.15") * Decimal(evaluation.fluency_score)
    )
    return weighted.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


async def save_authenticated_result(
    session: AsyncSession,
    user: User,
    exercise: Exercise,
    evaluation: GeminiEvaluation,
    overall_score: Decimal,
) -> None:
    values = {
        "user_id": user.user_id,
        "exercise_id": exercise.exercise_id,
        "accuracy_score": evaluation.accuracy_score,
        "grammar_score": evaluation.grammar_score,
        "naturalness_score": evaluation.naturalness_score,
        "fluency_score": evaluation.fluency_score,
        "overall_score": overall_score,
        "recognized_translation": evaluation.recognized_translation,
        "feedback": evaluation.feedback,
        # Use wall-clock time after evaluation, rather than transaction start.
        "completed_at": func.clock_timestamp(),
    }
    result_columns = {
        key: value
        for key, value in values.items()
        if key not in {"user_id", "exercise_id"}
    }

    statement = insert(UserExercise).values(**values)
    statement = statement.on_conflict_do_update(
        index_elements=[
            UserExercise.user_id,
            UserExercise.exercise_id,
        ],
        set_=result_columns,
    )
    saved = await session.execute(statement.returning(UserExercise.completed_at))
    completed_at = saved.scalar_one()

    activity = insert(UserDailyActivity).values(
        user_id=user.user_id,
        activity_date=cast(func.timezone(ACTIVITY_TIMEZONE, completed_at), Date),
        completed_attempts=1,
    )
    activity = activity.on_conflict_do_update(
        index_elements=[UserDailyActivity.user_id, UserDailyActivity.activity_date],
        set_={"completed_attempts": UserDailyActivity.completed_attempts + 1},
    )
    await session.execute(activity)

    await session.commit()


@router.get("/{exercise_id}/result", response_model=SavedEvaluationResponse)
async def get_saved_result(
    source_code: str,
    target_code: str,
    exercise_id: int,
    session: AsyncSession = Depends(get_database_session),
    current_user: User = Depends(get_current_user),
) -> SavedEvaluationResponse:
    # Ownership is required even for public exercises. Changing language
    # preferences must not make a learner's earlier results inaccessible.
    row = (await session.execute(
        select(UserExercise, Exercise)
        .options(joinedload(Exercise.topic))
        .join(Exercise, Exercise.exercise_id == UserExercise.exercise_id)
        .where(
            UserExercise.user_id == current_user.user_id,
            UserExercise.exercise_id == exercise_id,
            Exercise.source_language.has(code=source_code),
            Exercise.target_language.has(code=target_code),
        )
    )).one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail="No saved result found for this exercise.")
    result, exercise = row
    return SavedEvaluationResponse(
        exercise_id=exercise.exercise_id,
        title=exercise.title,
        level=exercise.level,
        topic_name=exercise.topic.name if exercise.topic is not None else None,
        source_text=exercise.source_text,
        time_limit_seconds=exercise.time_limit_seconds,
        preferred_solutions=exercise.preferred_solutions,
        preferred_solution_levels=exercise.preferred_solution_levels,
        recognized_translation=result.recognized_translation,
        feedback=result.feedback,
        completed_at=result.completed_at,
        accuracy_score=result.accuracy_score,
        grammar_score=result.grammar_score,
        naturalness_score=result.naturalness_score,
        fluency_score=result.fluency_score,
        overall_score=result.overall_score,
    )


@router.post("/{exercise_id}/evaluate", response_model=EvaluationResponse)
async def evaluate_exercise(
    source_code: str,
    target_code: str,
    exercise_id: int,
    audio: Annotated[UploadFile, File(description="The learner's recorded answer")],
    feedback_language: Annotated[FeedbackLanguage, Form()] = "en",
    session: AsyncSession = Depends(get_database_session),
    current_user: User | None = Depends(get_optional_current_user),
) -> EvaluationResponse:
    source, target = await resolve_language_pair(session, source_code, target_code)
    enforce_native_language(current_user, source)
    exercise = await session.scalar(
        select(Exercise)
        .options(
            joinedload(Exercise.source_language),
            joinedload(Exercise.target_language),
        )
        .where(
            Exercise.exercise_id == exercise_id,
            Exercise.source_language_id == source.language_id,
            Exercise.target_language_id == target.language_id,
            Exercise.is_active.is_(True),
        )
    )
    if exercise is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Exercise not found.",
        )

    enforce_exercise_access(current_user, exercise)

    mime_type = (audio.content_type or "").split(";", maxsplit=1)[0].lower()
    if mime_type not in SUPPORTED_AUDIO_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported audio format.",
        )

    try:
        audio_bytes = await audio.read(MAX_AUDIO_SIZE_BYTES + 1)
    finally:
        await audio.close()

    if not audio_bytes:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The audio recording is empty.",
        )
    if len(audio_bytes) > MAX_AUDIO_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="The audio recording exceeds the 10 MB limit.",
        )

    normalized_mime_type = "audio/m4a" if mime_type == "audio/x-m4a" else mime_type
    try:
        evaluation = await evaluate_audio(
            exercise,
            audio_bytes,
            normalized_mime_type,
            feedback_language,
        )
    except EvaluationServiceError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=str(exc),
        ) from exc

    overall_score = calculate_overall_score(evaluation)
    should_save = current_user is not None and evaluation.is_valid_response
    if should_save:
        await save_authenticated_result(
            session,
            current_user,
            exercise,
            evaluation,
            overall_score,
        )

    return EvaluationResponse(
        exercise_id=exercise.exercise_id,
        is_valid_response=evaluation.is_valid_response,
        recognized_translation=evaluation.recognized_translation,
        accuracy_score=evaluation.accuracy_score,
        grammar_score=evaluation.grammar_score,
        naturalness_score=evaluation.naturalness_score,
        fluency_score=evaluation.fluency_score,
        overall_score=float(overall_score),
        feedback=evaluation.feedback,
        recommended_translations=evaluation.recommended_translations,
        preferred_solutions=exercise.preferred_solutions,
        preferred_solution_levels=exercise.preferred_solution_levels,
        saved=should_save,
    )
