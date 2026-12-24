from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


class FeedbackCreate(BaseModel):
    category: Literal["suggestion", "bug", "evaluation", "other"]
    message: str = Field(min_length=10, max_length=3000)
    anonymous: bool = False

    @field_validator("message", mode="before")
    @classmethod
    def trim_message(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value


class FeedbackReceipt(BaseModel):
    feedback_id: UUID


class EvaluationReportCreate(BaseModel):
    exercise_id: int = Field(gt=0)
    exercise_prompt: str = Field(min_length=1, max_length=10000)
    recognized_translation: str = Field(max_length=10000)
    is_valid_response: bool
    accuracy_score: float = Field(ge=0, le=100)
    grammar_score: float = Field(ge=0, le=100)
    naturalness_score: float = Field(ge=0, le=100)
    fluency_score: float = Field(ge=0, le=100)
    overall_score: float = Field(ge=0, le=100)
    feedback: list[Annotated[str, Field(max_length=10000)]] = Field(max_length=100)
    message: str = Field(default="", max_length=1000)

    @field_validator("message", mode="before")
    @classmethod
    def trim_message(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value
