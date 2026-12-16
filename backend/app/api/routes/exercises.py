from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, literal, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.api.dependencies.auth import get_optional_current_user
from app.db.session import get_database_session
from app.models.exercise import Exercise
from app.models.language import Language
from app.models.topic import Topic
from app.models.user import User
from app.models.user_exercise import UserExercise
from app.schemas.exercise import CEFRLevel, ExerciseListResponse, ExercisePublic, ExerciseStudy, ExerciseSummary


router = APIRouter(
    prefix="/practice/{source_code}/{target_code}/exercises",
    tags=["Exercises"],
)


async def resolve_language_pair(
    session: AsyncSession,
    source_code: str,
    target_code: str,
) -> tuple[Language, Language]:
    if source_code == target_code:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Source and target languages must be different.",
        )
    languages = list(
        await session.scalars(
            select(Language).where(
                Language.code.in_([source_code, target_code]),
                Language.is_active.is_(True),
            )
        )
    )
    by_code = {language.code: language for language in languages}
    if source_code not in by_code or target_code not in by_code:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source or target language not found.",
        )
    return by_code[source_code], by_code[target_code]


def enforce_native_language(user: User | None, source: Language) -> None:
    if user is not None and user.native_language_id != source.language_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Signed-in users must practise from their native language.",
        )


def enforce_exercise_access(user: User | None, exercise: Exercise) -> None:
    if user is None and not exercise.is_public:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in to practise this exercise.",
            headers={"WWW-Authenticate": "Bearer"},
        )


def exercise_catalog_filters(
    source: Language, target: Language, level: CEFRLevel | None, topic: list[str] | None,
):
    filters = [
        Exercise.is_active.is_(True),
        Exercise.source_language_id == source.language_id,
        Exercise.target_language_id == target.language_id,
    ]
    if level is not None:
        filters.append(Exercise.level == level)
    if topic:
        filters.append(Exercise.topic_id.in_(select(Topic.topic_id).where(Topic.slug.in_(topic))))
    return filters


def exercise_completion_filter(user: User, completed: bool):
    saved_exercises = (
        select(UserExercise.exercise_id)
        .where(UserExercise.user_id == user.user_id)
        .correlate(None)
    )
    return Exercise.exercise_id.in_(saved_exercises) if completed else Exercise.exercise_id.not_in(saved_exercises)


@router.get("", response_model=ExerciseListResponse)
async def list_exercises(
    source_code: str,
    target_code: str,
    session: AsyncSession = Depends(get_database_session),
    current_user: User | None = Depends(get_optional_current_user),
    level: Annotated[CEFRLevel | None, Query()] = None,
    limit: Annotated[int | None, Query(ge=1, le=100)] = None,
    offset: Annotated[int, Query(ge=0)] = 0,
    topic: Annotated[list[str] | None, Query()] = None,
    completed: bool | None = None,
) -> ExerciseListResponse:
    if limit is None:
        limit = 50 if current_user is not None else 20
    source, target = await resolve_language_pair(session, source_code, target_code)
    enforce_native_language(current_user, source)
    filters = exercise_catalog_filters(source, target, level, topic)
    if current_user is not None and completed is not None:
        filters.append(exercise_completion_filter(current_user, completed))

    score_col = (
        UserExercise.overall_score if current_user is not None else literal(None)
    ).label("overall_score")
    ordering = [Exercise.exercise_id]
    if current_user is None:
        # Apply guest access ordering before pagination, with a stable ID tie-breaker.
        ordering.insert(0, Exercise.is_public.desc())
    query = (
        select(Exercise, score_col, func.count().over().label("total_count"))
        .where(*filters)
        .order_by(*ordering)
        .limit(limit)
        .offset(offset)
    )
    if current_user is not None:
        query = query.outerjoin(
            UserExercise,
            (UserExercise.exercise_id == Exercise.exercise_id)
            & (UserExercise.user_id == current_user.user_id),
        )
    rows = (await session.execute(query)).all()
    total = rows[0].total_count if rows else 0
    if not rows and offset > 0:
        total = await session.scalar(
            select(func.count(Exercise.exercise_id)).where(*filters)
        ) or 0

    return ExerciseListResponse(
        items=[
            ExerciseSummary(
                exercise_id=exercise.exercise_id,
                title=exercise.title,
                level=exercise.level,
                time_limit_seconds=exercise.time_limit_seconds,
                is_public=exercise.is_public,
                is_locked=current_user is None and not exercise.is_public,
                completed=overall_score is not None,
                overall_score=(
                    float(overall_score) if overall_score is not None else None
                ),
            )
            for exercise, overall_score, _ in rows
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{exercise_id}/next", response_model=int | None)
async def get_next_exercise(
    source_code: str,
    target_code: str,
    exercise_id: int,
    session: AsyncSession = Depends(get_database_session),
    current_user: User | None = Depends(get_optional_current_user),
    level: Annotated[CEFRLevel | None, Query()] = None,
    topic: Annotated[list[str] | None, Query()] = None,
    include_completed: bool = False,
    completed: bool | None = None,
) -> int | None:
    source, target = await resolve_language_pair(session, source_code, target_code)
    enforce_native_language(current_user, source)

    candidates = (
        select(Exercise.exercise_id)
        .where(*exercise_catalog_filters(source, target, level, topic))
        .order_by(Exercise.exercise_id)
        .limit(1)
    )
    if current_user is not None and completed is not None:
        candidates = candidates.where(exercise_completion_filter(current_user, completed))
    if current_user is None:
        return await session.scalar(
            candidates.where(Exercise.is_public.is_(True), Exercise.exercise_id > exercise_id)
        )

    if include_completed:
        return await session.scalar(candidates.where(Exercise.exercise_id > exercise_id))

    saved_result = select(UserExercise.exercise_id).where(
        UserExercise.exercise_id == Exercise.exercise_id,
        UserExercise.user_id == current_user.user_id,
    ).exists()
    eligible = candidates.where(~saved_result) if completed is None else candidates
    following = eligible.where(Exercise.exercise_id > exercise_id).scalar_subquery()
    earlier = eligible.where(Exercise.exercise_id < exercise_id).scalar_subquery()
    return await session.scalar(select(func.coalesce(following, earlier)))


async def load_accessible_exercise(
    source_code: str,
    target_code: str,
    exercise_id: int,
    session: AsyncSession,
    current_user: User | None,
) -> Exercise:
    source, target = await resolve_language_pair(session, source_code, target_code)
    enforce_native_language(current_user, source)
    exercise = await session.scalar(
        select(Exercise).options(joinedload(Exercise.topic)).where(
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
    return exercise


@router.get("/{exercise_id}/study", response_model=ExerciseStudy)
async def study_exercise(
    source_code: str,
    target_code: str,
    exercise_id: int,
    session: AsyncSession = Depends(get_database_session),
    current_user: User | None = Depends(get_optional_current_user),
) -> ExerciseStudy:
    exercise = await load_accessible_exercise(
        source_code, target_code, exercise_id, session, current_user,
    )
    return ExerciseStudy(
        exercise_id=exercise.exercise_id,
        title=exercise.title,
        level=exercise.level,
        topic_name=exercise.topic.name if exercise.topic is not None else None,
        source_text=exercise.source_text,
        preferred_solutions=exercise.preferred_solutions,
        preferred_solution_levels=exercise.preferred_solution_levels,
        time_limit_seconds=exercise.time_limit_seconds,
    )


@router.get("/{exercise_id}", response_model=ExercisePublic)
async def get_exercise(
    source_code: str,
    target_code: str,
    exercise_id: int,
    session: AsyncSession = Depends(get_database_session),
    current_user: User | None = Depends(get_optional_current_user),
) -> ExercisePublic:
    exercise = await load_accessible_exercise(
        source_code, target_code, exercise_id, session, current_user,
    )

    overall_score = None
    if current_user is not None:
        stored_score = await session.scalar(
            select(UserExercise.overall_score).where(
                UserExercise.user_id == current_user.user_id,
                UserExercise.exercise_id == exercise.exercise_id,
            )
        )
        overall_score = float(stored_score) if stored_score is not None else None

    return ExercisePublic(
        exercise_id=exercise.exercise_id,
        title=exercise.title,
        level=exercise.level,
        topic_name=exercise.topic.name if exercise.topic is not None else None,
        source_text=exercise.source_text,
        time_limit_seconds=exercise.time_limit_seconds,
        is_public=exercise.is_public,
        is_locked=False,
        completed=overall_score is not None,
        overall_score=overall_score,
    )
