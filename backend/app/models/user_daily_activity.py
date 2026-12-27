from datetime import date
from uuid import UUID

from sqlalchemy import CheckConstraint, Date, ForeignKey, Integer
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


ACTIVITY_TIMEZONE = "Asia/Dhaka"


class UserDailyActivity(Base):
    __tablename__ = "user_daily_activity"
    __table_args__ = (
        CheckConstraint("completed_attempts > 0", name="ck_user_daily_activity_positive_attempts"),
    )

    # The composite primary-key index supports user and user/date-range queries.
    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.user_id", ondelete="CASCADE"), primary_key=True,
    )
    activity_date: Mapped[date] = mapped_column(Date, primary_key=True)
    completed_attempts: Mapped[int] = mapped_column(Integer)
