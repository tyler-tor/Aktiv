"""`flask demo reset` restores only the demo user's data, idempotently."""
import pytest
from sqlalchemy import delete, insert, select

from app import create_app
from app.models import Comment, Route, User, Workout, db
from app.models.user import DEMO_EMAIL, DemoAccountProtected, follows
from app.seeds import seed_demo_data
from app.seeds.demo import reset_demo, seed_snapshot


def user(email):
    return db.session.scalar(select(User).where(User.email == email))


def demo_state():
    """The demo user's data by natural keys (comparable across resets)."""
    demo = user(DEMO_EMAIL)
    email = dict(db.session.execute(select(User.id, User.email)).all())
    routes = {r.id: r for r in db.session.scalars(select(Route))}
    workouts = {w.id: w for w in db.session.scalars(select(Workout))}

    def comments_on(attr, target_id):
        return tuple(sorted((email[c.user_id], c.body) for c in db.session.scalars(
            select(Comment).where(getattr(Comment, attr) == target_id))))

    own_routes = sorted((r.title, r.description, r.start_lat, r.end_lng, r.distance_m,
                         comments_on('route_id', r.id)) for r in routes.values() if r.user_id == demo.id)
    own_workouts = sorted((w.title, w.description, w.distance_m, comments_on('workout_id', w.id))
                          for w in workouts.values() if w.user_id == demo.id)
    elsewhere = sorted(
        ('route' if c.route_id else 'workout',
         (routes[c.route_id] if c.route_id else workouts[c.workout_id]).title, c.body)
        for c in db.session.scalars(select(Comment).where(Comment.user_id == demo.id))
        if (routes[c.route_id] if c.route_id else workouts[c.workout_id]).user_id != demo.id)
    following = sorted(email[i] for i in db.session.scalars(
        select(follows.c.followed_id).where(follows.c.follower_id == demo.id)))
    followers = sorted(email[i] for i in db.session.scalars(
        select(follows.c.follower_id).where(follows.c.followed_id == demo.id)))
    return {'profile': (demo.username, demo.first_name, demo.last_name, demo.profile_picture),
            'routes': own_routes, 'workouts': own_workouts, 'elsewhere': elsewhere,
            'following': following, 'followers': followers}


def other_users_state():
    """Everything that does NOT involve the demo user, by natural keys."""
    demo_id = user(DEMO_EMAIL).id
    email = dict(db.session.execute(select(User.id, User.email)).all())
    demo_routes = set(db.session.scalars(select(Route.id).where(Route.user_id == demo_id)))
    demo_workouts = set(db.session.scalars(select(Workout.id).where(Workout.user_id == demo_id)))
    routes = sorted((email[r.user_id], r.title, r.description, r.distance_m)
                    for r in db.session.scalars(select(Route).where(Route.user_id != demo_id)))
    workouts = sorted((email[w.user_id], w.title, w.description)
                      for w in db.session.scalars(select(Workout).where(Workout.user_id != demo_id)))
    comments = sorted((email[c.user_id], c.route_id or 0, c.workout_id or 0, c.body) for c in db.session.scalars(
        select(Comment).where(Comment.user_id != demo_id))
        if c.route_id not in demo_routes and c.workout_id not in demo_workouts)
    follow_rows = sorted((email[a], email[b]) for a, b in db.session.execute(
        select(follows.c.follower_id, follows.c.followed_id)
        .where(follows.c.follower_id != demo_id, follows.c.followed_id != demo_id)))
    users = sorted((u.email, u.username, u.hashed_password) for u in db.session.scalars(
        select(User).where(User.id != demo_id)))
    return {'routes': routes, 'workouts': workouts, 'comments': comments,
            'follows': follow_rows, 'users': users}


@pytest.fixture
def seeded(app):
    seed_demo_data()
    return app


def mess_everything_up():
    """What visitors (and other users) might do: the demo user's edits AND
    other users' own activity, which the reset must leave alone."""
    demo = user(DEMO_EMAIL)
    marnie = user('marnie@aa.io')
    tammie = user('tammie@aa.io')
    demo_routes = db.session.scalars(select(Route).where(Route.user_id == demo.id).order_by(Route.id)).all()
    demo_workouts = db.session.scalars(select(Workout).where(Workout.user_id == demo.id).order_by(Workout.id)).all()
    # demo: edit a route, delete another, add a new one with a comment by marnie
    demo_routes[0].title = 'Hacked title'
    db.session.delete(demo_routes[1])
    extra = Route(user_id=demo.id, title='Spam', description='spam', image_url='/x.svg', start_lat=1,
                  start_lng=2, end_lat=3, end_lng=4, traveling_mode='WALKING', distance_m=5)
    db.session.add(extra)
    db.session.flush()
    db.session.add(Comment(user_id=marnie.id, route_id=extra.id, body='nice spam'))
    # demo: delete a workout, edit another's distance
    db.session.delete(demo_workouts[0])
    demo_workouts[1].distance_m = 1
    # demo: comments elsewhere, profile edits, follows
    tammie_route = db.session.scalars(select(Route).where(Route.user_id == tammie.id)).first()
    db.session.add(Comment(user_id=demo.id, route_id=tammie_route.id, body='demo was here'))
    for c in db.session.scalars(select(Comment).where(Comment.user_id == demo.id, Comment.workout_id.is_not(None))).all()[:2]:
        db.session.delete(c)
    demo.first_name = 'Mallory'
    demo.profile_picture = '/evil.png'
    db.session.execute(delete(follows).where(follows.c.follower_id == demo.id))
    db.session.execute(insert(follows).values(follower_id=tammie.id, followed_id=demo.id)) \
        if not db.session.execute(select(follows).where(follows.c.follower_id == tammie.id,
                                                        follows.c.followed_id == demo.id)).first() else None
    # other users' own activity (must survive the reset)
    db.session.add(Route(user_id=marnie.id, title='Marnie new', description='mine', image_url='/m.svg',
                         start_lat=5, start_lng=6, end_lat=7, end_lng=8, traveling_mode='BICYCLING', distance_m=9))
    db.session.add(Comment(user_id=marnie.id, route_id=tammie_route.id, body='marnie comment'))
    db.session.execute(delete(follows).where(follows.c.follower_id == tammie.id,
                                             follows.c.followed_id == marnie.id))
    db.session.commit()


def test_fresh_seed_needs_no_changes(seeded):
    assert reset_demo() == {}


def test_snapshot_describes_the_seeded_demo_user(seeded):
    snapshot = seed_snapshot()
    assert snapshot['profile']['username'] == 'Demouser'
    assert len(snapshot['routes']) == len(demo_state()['routes']) > 0
    assert len(snapshot['workouts']) == len(demo_state()['workouts']) > 0
    assert snapshot['following'] and snapshot['followers']


def test_reset_restores_demo_and_leaves_everyone_else_alone(seeded):
    before_demo = demo_state()
    mess_everything_up()
    after_mess_others = other_users_state()
    assert demo_state() != before_demo

    changes = reset_demo()
    db.session.commit()
    assert changes['routes restored'] == 2 and changes['routes removed'] == 2
    assert demo_state() == before_demo
    assert other_users_state() == after_mess_others


def test_reset_is_idempotent(seeded):
    mess_everything_up()
    reset_demo()
    db.session.commit()
    assert reset_demo() == {}


def test_backfilled_paths_do_not_count_as_edits(seeded):
    demo = user(DEMO_EMAIL)
    route = db.session.scalars(select(Route).where(Route.user_id == demo.id)).first()
    route.encoded_polyline, route.polyline_precision = 'abc', 6
    route.distance_m, route.duration_s = 12345.6, 4321
    db.session.commit()
    assert reset_demo() == {}


def test_reset_recreates_a_deleted_demo_account(seeded):
    before = demo_state()
    demo_id = user(DEMO_EMAIL).id
    # bulk deletes (not the ORM), as a database accident would
    db.session.execute(delete(Comment).where(Comment.user_id == demo_id))
    for model, column in ((Comment, Comment.route_id), (Comment, Comment.workout_id)):
        ids = select(Route.id).where(Route.user_id == demo_id) if column is Comment.route_id \
            else select(Workout.id).where(Workout.user_id == demo_id)
        db.session.execute(delete(Comment).where(column.in_(ids)))
    db.session.execute(delete(Route).where(Route.user_id == demo_id))
    db.session.execute(delete(Workout).where(Workout.user_id == demo_id))
    db.session.execute(delete(follows).where((follows.c.follower_id == demo_id) | (follows.c.followed_id == demo_id)))
    db.session.execute(delete(User).where(User.id == demo_id))
    db.session.commit()
    changes = reset_demo()
    db.session.commit()
    assert changes['demo user recreated'] == 1
    assert demo_state() == before
    assert user(DEMO_EMAIL).check_password('password')


def test_cli_reset_and_dry_run(seeded):
    mess_everything_up()
    messed = demo_state()
    runner = seeded.test_cli_runner()
    dry = runner.invoke(args=['demo', 'reset', '--dry-run'])
    assert dry.exit_code == 0 and 'dry run, nothing saved' in dry.output and 'routes restored 2' in dry.output
    assert demo_state() == messed
    real = runner.invoke(args=['demo', 'reset'])
    assert real.exit_code == 0 and 'routes restored 2' in real.output
    again = runner.invoke(args=['demo', 'reset'])
    assert 'already matches the seed data' in again.output


def test_cli_refuses_an_empty_database(app):
    result = app.test_cli_runner().invoke(args=['demo', 'reset'])
    assert result.exit_code != 0 and 'flask seed all' in result.output


def test_cli_runs_in_production(prod_env, tmp_path):
    prod_env.setenv('DATABASE_URL', f'sqlite:///{tmp_path}/prod.db')
    app = create_app('production')
    with app.app_context():
        db.create_all()
        seed_demo_data()
        user(DEMO_EMAIL).first_name = 'Changed'
        db.session.commit()
        result = app.test_cli_runner().invoke(args=['demo', 'reset'])
        assert result.exit_code == 0, result.output
        assert 'profile fields restored 1' in result.output
        # other seed users keep their random production passwords
        assert not user('marnie@aa.io').check_password('password')
        db.drop_all()


def test_demo_account_cannot_be_deleted(seeded):
    db.session.delete(user(DEMO_EMAIL))
    with pytest.raises(DemoAccountProtected):
        db.session.flush()
    db.session.rollback()
    assert user(DEMO_EMAIL) is not None
