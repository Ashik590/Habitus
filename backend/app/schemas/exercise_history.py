from datetime import datetime

from pydantic import BaseModel

from app.schemas.exercise import CEFRLevel


class ExerciseHistoryItem(BaseModel):
    exercise_id: int
    title: str
    level: CEFRLevel
    source_language_code: str
    source_language_name: str
    target_language_code: str
    target_language_name: str
    overall_score: float
    completed_at: datetime | None


class ExerciseHistoryResponse(BaseModel):
    items: list[ExerciseHistoryItem]
    total: int
    limit: int
    offset: int
