"""Mapbox route paths: polyline precision and waypoints

routes.polyline_precision (small integer, NOT NULL): decimal places of the
    stored encoded polyline. Existing rows get 5 (paths stored before the move
    to Mapbox); the default for new rows is 6 (Mapbox "polyline6").
routes.waypoints (JSON, nullable): points between start and finish, in
    travel order, as [{"lat": .., "lng": ..}, ...].

Existing paths stay valid; `flask directions backfill` recomputes them with
Mapbox when a server token is configured.

Revision ID: 1c3e5a7b9d20
Revises: f7a0d5c8e3b4
Create Date: 2026-11-24 21:00:00
"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = '1c3e5a7b9d20'
down_revision = 'f7a0d5c8e3b4'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('routes') as batch_op:
        # server_default 5 fills the existing rows ...
        batch_op.add_column(sa.Column('polyline_precision', sa.SmallInteger(),
                                      nullable=False, server_default='5'))
        batch_op.add_column(sa.Column('waypoints', sa.JSON(), nullable=True))
    with op.batch_alter_table('routes') as batch_op:
        # ... and from now on a row inserted without a value gets 6.
        batch_op.alter_column('polyline_precision', existing_type=sa.SmallInteger(),
                              existing_nullable=False, server_default='6')


def downgrade():
    # The older code reads every path with precision 5; a precision-6 path
    # would be drawn in the wrong place, so those paths are cleared (the app
    # then draws a straight line until they are recomputed).
    op.execute("UPDATE routes SET encoded_polyline = NULL WHERE polyline_precision <> 5")
    with op.batch_alter_table('routes') as batch_op:
        batch_op.drop_column('waypoints')
        batch_op.drop_column('polyline_precision')
