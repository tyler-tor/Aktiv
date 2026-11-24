"""Tables live in the default schema in every environment (no per-app SCHEMA)."""
from sqlalchemy import inspect

from app import create_app
from app.models import db


def test_production_models_use_the_default_schema(prod_env):
    prod_env.setenv('SCHEMA', 'flask_schema')  # an old .env may still set it: ignored
    app = create_app('production')
    with app.app_context():
        assert all(table.schema is None for table in db.metadata.sorted_tables)
        db.create_all()
        names = set(inspect(db.engine).get_table_names())
        assert {'users', 'follows', 'routes', 'workouts', 'comments'} <= names
        db.drop_all()


def test_seed_reset_is_refused_in_production(prod_env):
    app = create_app('production')
    with app.app_context():
        db.create_all()
        result = app.test_cli_runner().invoke(args=['seed', 'undo'])
        assert result.exit_code != 0
        assert 'disabled in production' in result.output
        db.drop_all()
