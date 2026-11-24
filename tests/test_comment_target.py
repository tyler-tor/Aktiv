"""Comments belong to exactly one of a route or a workout; seed passwords."""
import pytest
from sqlalchemy.exc import IntegrityError

from app import create_app
from app.models import Comment, Route, User, Workout, db
from app.seeds import seed_demo_data
from tests.conftest import make_user


def _route_and_workout(user):
    route = Route(user_id=user.id, title='R', description='d', image_url='/x.svg', start_lat=1,
                  start_lng=2, end_lat=3, end_lng=4, traveling_mode='WALKING', distance_m=10)
    workout = Workout(user_id=user.id, title='W', description='d', type='running',
                      distance_m=10, duration_s=60, image_url='/x.svg')
    db.session.add_all([route, workout])
    db.session.commit()
    return route, workout


def test_comment_on_one_target_is_fine(app):
    user = make_user()
    route, workout = _route_and_workout(user)
    db.session.add_all([Comment(user_id=user.id, route_id=route.id, body='nice route'),
                        Comment(user_id=user.id, workout_id=workout.id, body='nice workout')])
    db.session.commit()
    assert db.session.query(Comment).count() == 2


@pytest.mark.parametrize('targets', ['both', 'neither'])
def test_database_rejects_both_or_neither(app, targets):
    user = make_user()
    route, workout = _route_and_workout(user)
    ids = {'route_id': route.id, 'workout_id': workout.id} if targets == 'both' else {}
    db.session.add(Comment(user_id=user.id, body='x', **ids))
    with pytest.raises(IntegrityError) as error:
        db.session.commit()
    db.session.rollback()
    assert 'ck_comments_exactly_one_target' in str(error.value) or 'CHECK' in str(error.value)


def test_local_seed_users_keep_the_shared_password(app):
    seed_demo_data()
    for user in db.session.query(User).all():
        assert user.check_password('password'), user.email


def test_production_seed_gives_other_users_random_passwords(prod_env):
    app = create_app('production')
    with app.app_context():
        db.create_all()
        seed_demo_data()
        users = {u.email: u for u in db.session.query(User).all()}
        assert users['demo@aa.io'].check_password('password')
        others = [u for email, u in users.items() if email != 'demo@aa.io']
        assert len(others) == 4
        assert not any(u.check_password('password') for u in others)
        # each one different
        assert len({u.hashed_password for u in others}) == 4
        db.drop_all()
