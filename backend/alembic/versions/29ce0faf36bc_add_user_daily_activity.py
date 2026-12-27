"""Record daily valid practice submissions independently of latest results."""

from alembic import op
import sqlalchemy as sa


revision = "29ce0faf36bc"
down_revision = "18bd9efe25ab"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "user_daily_activity",
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False),
        sa.Column("activity_date", sa.Date(), nullable=False),
        sa.Column("completed_attempts", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("user_id", "activity_date", name="pk_user_daily_activity"),
        sa.CheckConstraint("completed_attempts > 0", name="ck_user_daily_activity_positive_attempts"),
    )
    op.execute("ALTER TABLE user_daily_activity ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("user_daily_activity")
