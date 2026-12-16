"""Store learner feedback submitted through the application."""

from alembic import op
import sqlalchemy as sa


revision = "07ac8ded149a"
down_revision = "f65b7cdc0389"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "feedback",
        sa.Column("feedback_id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.user_id", ondelete="SET NULL"), nullable=True),
        sa.Column("category", sa.String(20), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("category IN ('suggestion', 'bug', 'evaluation', 'other')", name="ck_feedback_category"),
        sa.CheckConstraint("char_length(btrim(message)) BETWEEN 10 AND 3000", name="ck_feedback_message_length"),
    )
    op.create_index("ix_feedback_user_id", "feedback", ["user_id"])
    # Submissions go through FastAPI's database role. Public Data API roles get no access.
    op.execute("ALTER TABLE feedback ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index("ix_feedback_user_id", table_name="feedback")
    op.drop_table("feedback")
