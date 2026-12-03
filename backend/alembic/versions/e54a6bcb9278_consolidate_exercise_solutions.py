"""Store each preferred translation and its CEFR level together."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "e54a6bcb9278"
down_revision = "d43f59ab8167"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("exercises", sa.Column("solutions", postgresql.JSONB(), nullable=True))
    op.execute("""
        UPDATE exercises
        SET solutions = (
            SELECT jsonb_agg(
                jsonb_strip_nulls(jsonb_build_object(
                    'text', item.translation,
                    'level', preferred_solution_levels -> item.translation
                )) ORDER BY item.position
            )
            FROM unnest(preferred_solutions) WITH ORDINALITY AS item(translation, position)
        )
    """)
    op.execute("""
        CREATE FUNCTION valid_exercise_solutions(exercise_level text, solutions jsonb)
        RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
            SELECT CASE
                WHEN jsonb_typeof(solutions) IS DISTINCT FROM 'array' THEN false
                ELSE jsonb_array_length(solutions) > 0
                    AND NOT EXISTS (
                        SELECT 1 FROM jsonb_array_elements(solutions) AS entry(item)
                        WHERE jsonb_typeof(item -> 'text') IS DISTINCT FROM 'string'
                           OR (
                               item ->> 'level' IS NOT NULL AND (
                                   item ->> 'level' NOT IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')
                                   OR array_position(ARRAY['A1','A2','B1','B2','C1','C2'], item ->> 'level')
                                      > array_position(ARRAY['A1','A2','B1','B2','C1','C2'], exercise_level)
                               )
                           )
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
    op.alter_column("exercises", "solutions", nullable=False)
    op.create_check_constraint(
        "ck_exercises_solutions", "exercises", "valid_exercise_solutions(level, solutions)",
    )
    op.drop_constraint("ck_exercises_preferred_solution_levels", "exercises", type_="check")
    op.drop_constraint("ck_exercises_has_preferred_solution", "exercises", type_="check")
    op.drop_column("exercises", "preferred_solution_levels")
    op.drop_column("exercises", "preferred_solutions")


def downgrade() -> None:
    op.add_column("exercises", sa.Column("preferred_solutions", postgresql.ARRAY(sa.Text()), nullable=True))
    op.add_column("exercises", sa.Column("preferred_solution_levels", postgresql.JSONB(), nullable=True))
    op.execute("""
        UPDATE exercises
        SET preferred_solutions = ARRAY(
            SELECT item ->> 'text'
            FROM jsonb_array_elements(solutions) WITH ORDINALITY AS entry(item, position)
            ORDER BY position
        ), preferred_solution_levels = (
            SELECT jsonb_object_agg(item ->> 'text', item ->> 'level')
            FROM jsonb_array_elements(solutions) AS entry(item)
            WHERE item ->> 'level' IS NOT NULL
        )
    """)
    op.alter_column("exercises", "preferred_solutions", nullable=False)
    op.create_check_constraint(
        "ck_exercises_has_preferred_solution", "exercises", "cardinality(preferred_solutions) > 0",
    )
    op.create_check_constraint(
        "ck_exercises_preferred_solution_levels", "exercises",
        "valid_preferred_solution_levels(level, preferred_solutions, preferred_solution_levels)",
    )
    op.drop_constraint("ck_exercises_solutions", "exercises", type_="check")
    op.drop_column("exercises", "solutions")
    op.execute("DROP FUNCTION valid_exercise_solutions(text, jsonb)")
