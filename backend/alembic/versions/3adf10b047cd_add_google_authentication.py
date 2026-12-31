"""Allow Google identities alongside password authentication."""

from alembic import op
import sqlalchemy as sa


revision = "3adf10b047cd"
down_revision = "29ce0faf36bc"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("google_subject", sa.String(255), nullable=True))
    op.create_index("ix_users_google_subject", "users", ["google_subject"], unique=True)
    op.alter_column("users", "password_hash", existing_type=sa.String(255), nullable=True)
    op.create_check_constraint(
        "ck_users_authentication_method", "users",
        "password_hash IS NOT NULL OR google_subject IS NOT NULL",
    )


def downgrade() -> None:
    # The NOT NULL check prevents removing Google access from passwordless users.
    op.alter_column("users", "password_hash", existing_type=sa.String(255), nullable=False)
    op.drop_constraint("ck_users_authentication_method", "users", type_="check")
    op.drop_index("ix_users_google_subject", table_name="users")
    op.drop_column("users", "google_subject")
