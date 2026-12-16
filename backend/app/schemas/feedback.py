from typing import Literal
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
