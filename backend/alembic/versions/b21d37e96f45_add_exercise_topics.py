"""Assign one shared topic to each exercise."""

from alembic import op
import sqlalchemy as sa


revision = "b21d37e96f45"
down_revision = "a10c26d85e34"
branch_labels = None
depends_on = None


def upgrade() -> None:
    topics = op.create_table(
        "topics",
        sa.Column("topic_id", sa.SmallInteger(), sa.Identity(start=2), primary_key=True),
        sa.Column("slug", sa.String(60), nullable=False, unique=True),
        sa.Column("name", sa.String(80), nullable=False),
    )
    op.bulk_insert(topics, [{"topic_id": 1, "slug": "others", "name": "Others"}])
    op.bulk_insert(topics, [
        {"slug": "conditional-hypothetical", "name": "Conditional & Hypothetical"},
        {"slug": "storytelling", "name": "Storytelling"},
        {"slug": "restaurants-cafes", "name": "Restaurants & Cafés"},
        {"slug": "scolding-reprimanding", "name": "Scolding & Reprimanding"},
        {"slug": "motivational", "name": "Motivational"},
        {"slug": "philosophical", "name": "Philosophical"},
        {"slug": "historical", "name": "Historical"},
        {"slug": "surprise-reactions", "name": "Surprise & Reactions"},
        {"slug": "irony-sarcasm", "name": "Irony & Sarcasm"},
        {"slug": "humor", "name": "Humor"},
        {"slug": "romantic", "name": "Romantic"},
        {"slug": "criticizing", "name": "Criticizing"},
        {"slug": "travel", "name": "Travel"},
        {"slug": "questioning", "name": "Questioning"},
        {"slug": "instructions-commands", "name": "Instructions & Commands"},
        {"slug": "psychological", "name": "Psychological"},
        {"slug": "debate-reasoning", "name": "Debate & Reasoning"},
        {"slug": "apologies", "name": "Apologies"},
        {"slug": "work-business", "name": "Work & Business"},
        {"slug": "everyday-conversations", "name": "Everyday Conversations"},
    ])
    op.execute("ALTER TABLE topics ENABLE ROW LEVEL SECURITY")
    op.add_column(
        "exercises",
        sa.Column("topic_id", sa.SmallInteger(), server_default=sa.text("1"), nullable=False),
    )
    op.create_foreign_key(
        "fk_exercises_topic_id", "exercises", "topics", ["topic_id"], ["topic_id"],
        ondelete="RESTRICT",
    )
    op.create_index("ix_exercises_topic_id", "exercises", ["topic_id"])


def downgrade() -> None:
    op.drop_index("ix_exercises_topic_id", table_name="exercises")
    op.drop_constraint("fk_exercises_topic_id", "exercises", type_="foreignkey")
    op.drop_column("exercises", "topic_id")
    op.drop_table("topics")
