"""A comment belongs to exactly one of a route or a workout (CHECK constraint)

Adds ck_comments_exactly_one_target: (route_id IS NULL) <> (workout_id IS NULL).

Existing rows that would break it are fixed first:
  * neither id set: the comment is attached to nothing and never shown -> deleted
  * both ids set: the API always treated it as a route comment -> workout_id cleared

Revision ID: 2d4f6b8c0e31
Revises: 1c3e5a7b9d20
Create Date: 2026-11-24 22:00:00
"""
from alembic import op

# revision identifiers, used by Alembic.
revision = '2d4f6b8c0e31'
down_revision = '1c3e5a7b9d20'
branch_labels = None
depends_on = None

NAME = 'ck_comments_exactly_one_target'


def upgrade():
    op.execute("DELETE FROM comments WHERE route_id IS NULL AND workout_id IS NULL")
    op.execute("UPDATE comments SET workout_id = NULL WHERE route_id IS NOT NULL AND workout_id IS NOT NULL")
    # batch mode: SQLite cannot add a constraint to an existing table, so
    # Alembic rebuilds it there; Postgres gets a plain ALTER TABLE.
    with op.batch_alter_table('comments') as batch_op:
        batch_op.create_check_constraint(NAME, '(route_id IS NULL) <> (workout_id IS NULL)')


def downgrade():
    with op.batch_alter_table('comments') as batch_op:
        batch_op.drop_constraint(NAME, type_='check')
