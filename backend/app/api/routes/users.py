from datetime import timedelta
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.concurrency import run_in_threadpool
import httpx
from sqlalchemy import Date, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.api.dependencies.auth import get_current_user
from app.api.routes.exercises import resolve_language_pair
from app.core.uploads import (
    MAX_PROFILE_PICTURE_SIZE_BYTES,
    detect_profile_picture_extension,
    optimize_profile_picture,
    remove_stored_profile_picture,
    store_profile_picture,
)
from app.db.session import get_database_session
from app.models.exercise import Exercise
from app.models.language import Language
from app.models.user import User
from app.models.user_daily_activity import ACTIVITY_TIMEZONE, UserDailyActivity
from app.models.user_exercise import UserExercise
from app.schemas.activity import ActivityResponse, DailyActivity
from app.schemas.exercise import CEFRLevel
from app.schemas.exercise_history import ExerciseHistoryItem, ExerciseHistoryResponse
from app.schemas.statistics import DimensionAverages, LevelStatistics, StatisticsResponse
from app.schemas.user import NativeLanguageUpdate, PracticeLanguagesUpdate, UserResponse


router = APIRouter(prefix="/users", tags=["Users"])
CEFR_LEVELS: tuple[CEFRLevel, ...] = ("A1", "A2", "B1", "B2", "C1", "C2")


@router.get("/me", response_model=UserResponse)
async def get_my_profile(current_user: User = Depends(get_current_user)) -> User:
    return current_user


@router.get("/me/activity", response_model=ActivityResponse)
async def get_my_activity(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_database_session),
    year: int | None = Query(default=None, ge=2000, le=9998),
) -> ActivityResponse:
    today = await session.scalar(select(cast(func.timezone(ACTIVITY_TIMEZONE, func.clock_timestamp()), Date)))
    selected_year = today.year if year is None else year
    if selected_year > today.year:
        raise HTTPException(status_code=422, detail="Choose the current year or an earlier year.")

    # Only compact daily counters are read. Across-language streaks need the
    # user's earlier active dates as well as the selected year's calendar.
    result = await session.execute(
        select(UserDailyActivity.activity_date, UserDailyActivity.completed_attempts)
        .where(
            UserDailyActivity.user_id == current_user.user_id,
            UserDailyActivity.activity_date <= today,
        )
        .order_by(UserDailyActivity.activity_date)
    )
    rows = result.all()
    days = []
    streak = longest_streak = 0
    previous_date = None
    for activity_date, attempts in rows:
        streak = streak + 1 if previous_date == activity_date - timedelta(days=1) else 1
        longest_streak = max(longest_streak, streak)
        previous_date = activity_date
        if activity_date.year == selected_year:
            days.append(DailyActivity(activity_date=activity_date, completed_attempts=attempts))

    current_streak = streak if previous_date in (today, today - timedelta(days=1)) else 0
    first_year = min(selected_year, rows[0][0].year if rows else today.year)
    return ActivityResponse(
        year=selected_year,
        today=today,
        timezone=ACTIVITY_TIMEZONE,
        available_years=list(range(today.year, first_year - 1, -1)),
        days=days,
        total_attempts=sum(day.completed_attempts for day in days),
        active_days=len(days),
        current_streak=current_streak,
        longest_streak=longest_streak,
    )


@router.get("/me/exercise-history", response_model=ExerciseHistoryResponse)
async def get_my_exercise_history(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_database_session),
    limit: int = Query(default=10, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
) -> ExerciseHistoryResponse:
    # Each saved row is the latest valid completion of one exercise, across
    # all language pairs, including earlier practice preferences.
    total = await session.scalar(
        select(func.count()).select_from(UserExercise)
        .where(UserExercise.user_id == current_user.user_id)
    )
    source = aliased(Language)
    target = aliased(Language)
    rows = await session.execute(
        select(
            Exercise.exercise_id,
            Exercise.title,
            Exercise.level,
            source.code.label("source_language_code"),
            source.name.label("source_language_name"),
            target.code.label("target_language_code"),
            target.name.label("target_language_name"),
            UserExercise.overall_score,
            UserExercise.completed_at,
        )
        .select_from(UserExercise)
        .join(Exercise, Exercise.exercise_id == UserExercise.exercise_id)
        .join(source, source.language_id == Exercise.source_language_id)
        .join(target, target.language_id == Exercise.target_language_id)
        .where(UserExercise.user_id == current_user.user_id)
        .order_by(
            UserExercise.completed_at.desc().nulls_last(),
            UserExercise.exercise_id.desc(),
        )
        .limit(limit)
        .offset(offset)
    )
    return ExerciseHistoryResponse(
        items=[ExerciseHistoryItem(**row._mapping) for row in rows.all()],
        total=total or 0,
        limit=limit,
        offset=offset,
    )


@router.patch("/me/native-language", response_model=UserResponse)
async def update_native_language(
    update: NativeLanguageUpdate,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_database_session),
) -> User:
    language = await session.scalar(
        select(Language).where(
            Language.code == update.native_language_code,
            Language.is_active.is_(True),
        )
    )
    if language is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The selected native language is unavailable.",
        )
    if language.language_id == current_user.target_language_id:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Native and target languages must be different. Change your target language first.",
        )
    current_user.native_language_id = language.language_id
    current_user.native_language = language
    await session.commit()
    return current_user


@router.patch("/me/practice-languages", response_model=UserResponse)
async def update_practice_languages(
    update: PracticeLanguagesUpdate,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_database_session),
) -> User:
    native, target = await resolve_language_pair(
        session, update.native_language_code, update.target_language_code,
    )
    current_user.native_language_id = native.language_id
    current_user.native_language = native
    current_user.target_language_id = target.language_id
    current_user.target_language = target
    await session.commit()
    return current_user


@router.post("/me/profile-picture", response_model=UserResponse)
async def upload_profile_picture(
    picture: Annotated[
        UploadFile,
        File(description="A JPEG, PNG, or WebP profile picture up to 5 MB"),
    ],
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_database_session),
) -> User:
    content = await picture.read(MAX_PROFILE_PICTURE_SIZE_BYTES + 1)
    await picture.close()

    if not content:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Choose a non-empty image file.",
        )
    if len(content) > MAX_PROFILE_PICTURE_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Profile pictures must be 5 MB or smaller.",
        )

    if detect_profile_picture_extension(content) is None:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Profile pictures must be JPEG, PNG, or WebP images.",
        )

    try:
        optimized_picture = await run_in_threadpool(optimize_profile_picture, content)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    filename = f"{current_user.user_id.hex}-{uuid4().hex}.webp"
    previous_picture_url = current_user.profile_picture_url
    new_picture_url: str | None = None

    try:
        new_picture_url = await store_profile_picture(filename, optimized_picture, "webp")
        current_user.profile_picture_url = new_picture_url
        await session.commit()
    except (OSError, httpx.HTTPError, RuntimeError) as exc:
        await session.rollback()
        await remove_stored_profile_picture(new_picture_url)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="The profile picture could not be stored.",
        ) from exc
    except Exception:
        await session.rollback()
        await remove_stored_profile_picture(new_picture_url)
        raise

    await remove_stored_profile_picture(previous_picture_url)
    return current_user


@router.delete("/me/profile-picture", response_model=UserResponse)
async def remove_profile_picture(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_database_session),
) -> User:
    previous_picture_url = current_user.profile_picture_url
    current_user.profile_picture_url = None
    await session.commit()
    await remove_stored_profile_picture(previous_picture_url)
    return current_user


def optional_average(value: object) -> float | None:
    return round(float(value), 2) if value is not None else None


@router.get(
    "/me/practice/{source_code}/{target_code}/statistics",
    response_model=StatisticsResponse,
)
async def get_my_statistics(
    source_code: str,
    target_code: str,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_database_session),
) -> StatisticsResponse:
    source, target = await resolve_language_pair(session, source_code, target_code)
    if current_user.native_language_id != source.language_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Statistics must use your current native language as the source.",
        )
    pair_filters = [
        Exercise.source_language_id == source.language_id,
        Exercise.target_language_id == target.language_id,
    ]
    available_rows = await session.execute(
        select(Exercise.level, func.count(Exercise.exercise_id))
        .where(Exercise.is_active.is_(True), *pair_filters)
        .group_by(Exercise.level)
    )
    available_by_level = {
        level: int(count) for level, count in available_rows.all()
    }

    score_rows = await session.execute(
        select(
            Exercise.level,
            func.count(UserExercise.exercise_id),
            func.avg(UserExercise.overall_score),
        )
        .join(Exercise, Exercise.exercise_id == UserExercise.exercise_id)
        .where(UserExercise.user_id == current_user.user_id, *pair_filters)
        .group_by(Exercise.level)
    )
    scores_by_level = {row[0]: row for row in score_rows.all()}
    dimension_row = (
        await session.execute(
            select(
                func.avg(UserExercise.accuracy_score),
                func.avg(UserExercise.grammar_score),
                func.avg(UserExercise.naturalness_score),
                func.avg(UserExercise.fluency_score),
            )
            .join(Exercise, Exercise.exercise_id == UserExercise.exercise_id)
            .where(UserExercise.user_id == current_user.user_id, *pair_filters)
        )
    ).one()

    levels: list[LevelStatistics] = []
    total_completed = 0
    for level in CEFR_LEVELS:
        score_row = scores_by_level.get(level)
        completed = int(score_row[1]) if score_row is not None else 0
        total_completed += completed
        levels.append(
            LevelStatistics(
                level=level,
                current_score=(
                    optional_average(score_row[2])
                    if score_row is not None
                    else None
                ),
                exercises_completed=completed,
                exercises_available=available_by_level.get(level, 0),
            )
        )

    return StatisticsResponse(
        source_language=source.code,
        target_language=target.code,
        exercises_completed=total_completed,
        level_scores=levels,
        dimension_averages=DimensionAverages(
            accuracy=optional_average(dimension_row[0]),
            grammar=optional_average(dimension_row[1]),
            naturalness=optional_average(dimension_row[2]),
            fluency=optional_average(dimension_row[3]),
        ),
    )
