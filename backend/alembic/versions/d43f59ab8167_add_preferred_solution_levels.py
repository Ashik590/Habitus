"""Allow optional CEFR labels on preferred solutions."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "d43f59ab8167"
down_revision = "c32e48fa7056"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "exercises",
        sa.Column("preferred_solution_levels", postgresql.JSONB(), nullable=True),
    )
    op.execute("""
        CREATE FUNCTION valid_preferred_solution_levels(
            exercise_level text, solutions text[], labels jsonb
        ) RETURNS boolean
        LANGUAGE sql IMMUTABLE AS $$
            SELECT CASE
                WHEN labels IS NULL THEN true
                WHEN jsonb_typeof(labels) <> 'object' THEN false
                ELSE NOT EXISTS (
                    SELECT 1
                    FROM jsonb_each_text(labels) AS assignment(solution, cefr)
                    WHERE (assignment.solution = ANY(solutions)) IS NOT TRUE
                       OR assignment.cefr IS NULL
                       OR assignment.cefr NOT IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')
                       OR array_position(ARRAY['A1','A2','B1','B2','C1','C2'], assignment.cefr)
                          > array_position(ARRAY['A1','A2','B1','B2','C1','C2'], exercise_level)
                ) AND NOT EXISTS (
                    SELECT 1
                    FROM jsonb_each_text(labels) AS assignment(solution, cefr)
                    GROUP BY assignment.cefr
                    HAVING count(*) > 2
                )
            END
        $$
    """)
    op.create_check_constraint(
        "ck_exercises_preferred_solution_levels",
        "exercises",
        "valid_preferred_solution_levels(level, preferred_solutions, preferred_solution_levels)",
    )


def downgrade() -> None:
    op.drop_constraint("ck_exercises_preferred_solution_levels", "exercises", type_="check")
    op.drop_column("exercises", "preferred_solution_levels")
    op.execute("DROP FUNCTION valid_preferred_solution_levels(text, text[], jsonb)")
