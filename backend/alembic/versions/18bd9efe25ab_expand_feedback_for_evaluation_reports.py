"""Allow complete evaluation snapshots in feedback messages."""

from alembic import op


revision = "18bd9efe25ab"
down_revision = "07ac8ded149a"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("ck_feedback_message_length", "feedback", type_="check")
    op.create_check_constraint(
        "ck_feedback_message_length", "feedback",
        "char_length(btrim(message)) BETWEEN 10 AND 30000",
    )


def downgrade() -> None:
    # PostgreSQL rejects this downgrade if longer reports exist, preserving them.
    op.drop_constraint("ck_feedback_message_length", "feedback", type_="check")
    op.create_check_constraint(
        "ck_feedback_message_length", "feedback",
        "char_length(btrim(message)) BETWEEN 10 AND 3000",
    )
