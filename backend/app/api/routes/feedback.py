from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies.auth import get_current_user
from app.db.session import get_database_session
from app.models.feedback import Feedback
from app.models.user import User
from app.schemas.feedback import EvaluationReportCreate, FeedbackCreate, FeedbackReceipt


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


@router.post("/evaluation-reports", response_model=FeedbackReceipt, status_code=status.HTTP_201_CREATED)
async def submit_evaluation_report(
    submission: EvaluationReportCreate,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_database_session),
) -> FeedbackReceipt:
    # Keep the displayed attempt, including invalid results that are never saved
    # in user_exercises. A later attempt must not change the reported snapshot.
    feedback_points = "\n".join(
        f"{index}. {problem}" for index, problem in enumerate(submission.feedback, start=1)
    )
    message = "\n\n".join([
        f"Exercise #{submission.exercise_id}",
        f"Exercise prompt\n{submission.exercise_prompt}",
        f"Detected speech\n{submission.recognized_translation or 'No transcript available'}",
        "\n".join([
            "Evaluation",
            "Valid response" if submission.is_valid_response else "Invalid response",
            f"Accuracy — {submission.accuracy_score:g}/100",
            f"Grammar — {submission.grammar_score:g}/100",
            f"Naturalness — {submission.naturalness_score:g}/100",
            f"Fluency — {submission.fluency_score:g}/100",
            f"Overall score — {submission.overall_score:g}/100",
        ]),
        f"Feedback\n{feedback_points or 'No feedback provided'}",
        f"User message\n{submission.message or 'None provided'}",
    ])
    if len(message) > 30000:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The complete evaluation report exceeds the 30,000-character limit.",
        )
    feedback = Feedback(
        user_id=current_user.user_id,
        category="evaluation",
        message=message,
    )
    session.add(feedback)
    await session.commit()
    return FeedbackReceipt(feedback_id=feedback.feedback_id)
