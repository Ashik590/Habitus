"""Allow CEFR labels independently of the exercise level."""

from alembic import op


revision = "f65b7cdc0389"
down_revision = "e54a6bcb9278"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE FUNCTION valid_exercise_solutions(solutions jsonb)
        RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
            SELECT CASE
                WHEN jsonb_typeof(solutions) IS DISTINCT FROM 'array' THEN false
                ELSE jsonb_array_length(solutions) > 0
                    AND NOT EXISTS (
                        SELECT 1 FROM jsonb_array_elements(solutions) AS entry(item)
                        WHERE jsonb_typeof(item -> 'text') IS DISTINCT FROM 'string'
                           OR item ->> 'level' NOT IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')
                    )
                    AND NOT EXISTS (
                        SELECT 1 FROM jsonb_array_elements(solutions) AS entry(item)
                        WHERE item ->> 'level' IS NOT NULL
                        GROUP BY item ->> 'level'
                        HAVING count(DISTINCT item ->> 'text') > 2
                    )
                    AND NOT EXISTS (
                        SELECT 1 FROM jsonb_array_elements(solutions) AS entry(item)
                        GROUP BY item ->> 'text'
                        HAVING count(DISTINCT coalesce(item ->> 'level', '')) > 1
                    )
            END
        $$
    """)
    op.drop_constraint("ck_exercises_solutions", "exercises", type_="check")
    op.create_check_constraint("ck_exercises_solutions", "exercises", "valid_exercise_solutions(solutions)")


def downgrade() -> None:
    op.drop_constraint("ck_exercises_solutions", "exercises", type_="check")
    # Revalidate existing rows before restoring the earlier level cap.
    op.create_check_constraint("ck_exercises_solutions", "exercises", "valid_exercise_solutions(level, solutions)")
    op.execute("DROP FUNCTION valid_exercise_solutions(jsonb)")
