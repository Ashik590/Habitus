from datetime import date

from pydantic import BaseModel


class DailyActivity(BaseModel):
    activity_date: date
    completed_attempts: int


class ActivityResponse(BaseModel):
    year: int
    today: date
    timezone: str
    available_years: list[int]
    days: list[DailyActivity]
    total_attempts: int
    active_days: int
    current_streak: int
    longest_streak: int
