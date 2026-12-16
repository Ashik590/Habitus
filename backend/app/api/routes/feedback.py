from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies.auth import get_current_user
from app.db.session import get_database_session
from app.models.feedback import Feedback
from app.models.user import User
from app.schemas.feedback import FeedbackCreate, FeedbackReceipt


router = APIRouter(prefix="/feedback", tags=["Feedback"])


@router.post("", response_model=FeedbackReceipt, status_code=status.HTTP_201_CREATED)
async def submit_feedback(
    submission: FeedbackCreate,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_database_session),
) -> FeedbackReceipt:
    feedback = Feedback(
        user_id=None if submission.anonymous else current_user.user_id,
        category=submission.category,
        message=submission.message,
    )
    session.add(feedback)
    await session.commit()
    return FeedbackReceipt(feedback_id=feedback.feedback_id)
