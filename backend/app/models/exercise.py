from typing import NotRequired, TypedDict

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    ForeignKey,
    Identity,
    Index,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class ExerciseSolution(TypedDict):
    text: str
    level: NotRequired[str | None]


class Exercise(Base):
    __tablename__ = "exercises"
    __table_args__ = (
        CheckConstraint(
            "level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')",
            name="ck_exercises_level",
        ),
        CheckConstraint(
            "time_limit_seconds > 0",
            name="ck_exercises_positive_time_limit",
        ),
        CheckConstraint("valid_exercise_solutions(solutions)", name="ck_exercises_solutions"),
        CheckConstraint(
            "source_language_id <> target_language_id",
            name="ck_exercises_different_languages",
        ),
        CheckConstraint("title ~ '[^[:space:]]'", name="ck_exercises_title_not_blank"),
        UniqueConstraint(
            "source_language_id", "target_language_id", "title",
            name="uq_exercises_language_pair_title",
        ),
        Index(
            "ix_exercises_language_pair_level",
            "source_language_id",
            "target_language_id",
            "level",
        ),
    )

    exercise_id: Mapped[int] = mapped_column(
        BigInteger,
        Identity(),
        primary_key=True,
    )
    source_language_id: Mapped[int] = mapped_column(
        SmallInteger,
        ForeignKey("languages.language_id", ondelete="RESTRICT"),
        index=True,
    )
    target_language_id: Mapped[int] = mapped_column(
        SmallInteger,
        ForeignKey("languages.language_id", ondelete="RESTRICT"),
        index=True,
    )
    level: Mapped[str] = mapped_column(String(2))
    topic_id: Mapped[int] = mapped_column(
        SmallInteger,
        ForeignKey("topics.topic_id", name="fk_exercises_topic_id", ondelete="RESTRICT"),
        server_default=text("1"),
        index=True,
    )
    title: Mapped[str] = mapped_column(String(30))
    source_text: Mapped[str] = mapped_column(Text)
    solutions: Mapped[list[ExerciseSolution]] = mapped_column(JSONB())
    time_limit_seconds: Mapped[int]
    is_public: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("false"),
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=text("true"),
    )

    topic: Mapped["Topic"] = relationship()  # noqa: F821
    user_scores: Mapped[list["UserExercise"]] = relationship(  # noqa: F821
        back_populates="exercise",
        cascade="all, delete-orphan",
    )
    source_language: Mapped["Language"] = relationship(  # noqa: F821
        foreign_keys=[source_language_id],
        back_populates="source_exercises",
    )
    target_language: Mapped["Language"] = relationship(  # noqa: F821
        foreign_keys=[target_language_id],
        back_populates="target_exercises",
    )

    @property
    def preferred_solutions(self) -> list[str]:
        return [solution["text"] for solution in self.solutions]

    @property
    def preferred_solution_levels(self) -> dict[str, str] | None:
        labels = {}
        for solution in self.solutions:
            if level := solution.get("level"):
                labels[solution["text"]] = level
        return labels or None
