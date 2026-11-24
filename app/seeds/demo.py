"""`flask demo reset`: put the shared demo account back to the seed data.

Every visitor can click "Demo login", so the demo account collects whatever
people do with it. A nightly job (cron on the EC2, see the deployment notes)
runs `flask demo reset`, which restores ONLY the demo user's part of the
database:

  * the demo user row itself (recreated if missing; name, picture and the
    public demo password restored)
  * the demo user's routes and workouts: exactly the seed ones (extra ones are
    deleted, edited or deleted seed ones come back), and on those exactly the
    seed comments
  * comments the demo user wrote on other people's routes and workouts
  * who the demo user follows and who follows the demo user

Other users' own routes, workouts, comments and follows between other users
are never touched. (The only effect on them: their comments ON the demo
user's routes/workouts are reset together with those routes/workouts.)

Safe in production: nothing outside that list is deleted, it all happens in
one transaction, and running it twice in a row changes nothing the second
time (idempotent). --dry-run shows what would change and saves nothing.

How "the seed data" is known without copying it: the regular seed functions
run against a throwaway in-memory SQLite database, and the demo user's part
is read from there by natural keys (emails, titles, comment text), never by
database ids, which differ between databases.
"""
import time
from collections import Counter
from datetime import datetime, timezone

import click
from flask import Flask
from flask.cli import AppGroup
from sqlalchemy import delete, func, insert, select

from app.models import Comment, Route, User, Workout, db
from app.models.user import follows
from .users import DEMO_EMAIL, DEMO_PASSWORD

demo_commands = AppGroup('demo', help='Tools for the shared demo account.')

# Route columns that define "the same route". Distance, duration and the
# stored path are left out on purpose: `flask directions backfill` replaces
# them with Mapbox's numbers, and that must not count as an edit.
ROUTE_KEY = ('title', 'description', 'image_url', 'start_lat', 'start_lng',
             'end_lat', 'end_lng', 'traveling_mode')
ROUTE_FIELDS = ROUTE_KEY + ('distance_m', 'duration_s', 'optimize_waypoints', 'stopover')
WORKOUT_FIELDS = ('title', 'description', 'type', 'distance_m', 'duration_s', 'image_url')


def _route_key(route):
    return tuple(getattr(route, f) for f in ROUTE_KEY) + (tuple(
        (p['lat'], p['lng']) for p in (route.waypoints or [])),)


def _workout_key(workout):
    return tuple(getattr(workout, f) for f in WORKOUT_FIELDS)


# ---------------------------------------------------------------------------
# 1. What the seed says the demo account looks like
# ---------------------------------------------------------------------------
def seed_snapshot():
    """Return the demo user's seed state as plain data (no ids)."""
    from app.seeds import seed_demo_data  # local import: app.seeds imports this module

    scratch = Flask('aktiv-seed-snapshot')
    scratch.config.update(
        SQLALCHEMY_DATABASE_URI='sqlite://',  # in memory, gone afterwards
        SQLALCHEMY_TRACK_MODIFICATIONS=False,
        IS_PRODUCTION=False,
    )
    db.init_app(scratch)
    with scratch.app_context():
        try:
            db.create_all()
            seed_demo_data()
            demo = db.session.scalar(select(User).where(User.email == DEMO_EMAIL))
            return _describe_demo(demo)
        finally:
            db.session.remove()
            db.engine.dispose()


def _describe_demo(demo):
    email_of = dict(db.session.execute(select(User.id, User.email)).all())

    def comments_on(column, target_id):
        rows = db.session.execute(select(Comment.user_id, Comment.body)
                                  .where(column == target_id).order_by(Comment.id)).all()
        return [(email_of[uid], body) for uid, body in rows]

    routes = db.session.scalars(select(Route).order_by(Route.id)).all()
    workouts = db.session.scalars(select(Workout).order_by(Workout.id)).all()
    route_ref = {r.id: (email_of[r.user_id], r.title) for r in routes}
    workout_ref = {w.id: (email_of[w.user_id], w.title) for w in workouts}

    own_routes = [{'fields': {f: getattr(r, f) for f in ROUTE_FIELDS}, 'waypoints': r.waypoints,
                   'comments': comments_on(Comment.route_id, r.id)}
                  for r in routes if r.user_id == demo.id]
    own_workouts = [{'fields': {f: getattr(w, f) for f in WORKOUT_FIELDS},
                     'comments': comments_on(Comment.workout_id, w.id)}
                    for w in workouts if w.user_id == demo.id]

    elsewhere = db.session.scalars(select(Comment).where(Comment.user_id == demo.id)
                                   .order_by(Comment.id)).all()
    route_comments = [(*route_ref[c.route_id], c.body) for c in elsewhere
                      if c.route_id is not None and route_ref[c.route_id][0] != DEMO_EMAIL]
    workout_comments = [(*workout_ref[c.workout_id], c.body) for c in elsewhere
                        if c.workout_id is not None and workout_ref[c.workout_id][0] != DEMO_EMAIL]

    following = db.session.scalars(select(follows.c.followed_id).where(follows.c.follower_id == demo.id)).all()
    followers = db.session.scalars(select(follows.c.follower_id).where(follows.c.followed_id == demo.id)).all()
    return {
        'profile': {'username': demo.username, 'first_name': demo.first_name,
                    'last_name': demo.last_name, 'profile_picture': demo.profile_picture,
                    'hashed_password': demo.hashed_password},
        'routes': own_routes,
        'workouts': own_workouts,
        'route_comments': route_comments,      # (owner email, route title, body)
        'workout_comments': workout_comments,  # (owner email, workout title, body)
        'following': sorted(email_of[uid] for uid in following),
        'followers': sorted(email_of[uid] for uid in followers),
    }


# ---------------------------------------------------------------------------
# 2. Make the live database match it
# ---------------------------------------------------------------------------
class DemoResetError(click.ClickException):
    pass


def reset_demo(snapshot=None):
    """Bring the demo user's data back to the seed. Does NOT commit.

    Returns a Counter of what changed (empty = it already matched).
    The caller commits (or rolls back for a dry run).
    """
    snapshot = snapshot or seed_snapshot()
    changes = Counter()

    if db.session.scalar(select(func.count()).select_from(User)) == 0:
        raise DemoResetError(
            'The database has no users. Run `flask seed all` first; '
            '`flask demo reset` only repairs the demo account of a seeded database.')

    profile = snapshot['profile']
    # Row lock on Postgres, so two resets cannot interleave. SQLite ignores it.
    demo = db.session.scalar(select(User).where(User.email == DEMO_EMAIL).with_for_update())
    if demo is None:
        _check_username_free(profile['username'], None)
        demo = User(email=DEMO_EMAIL, username=profile['username'], first_name=profile['first_name'],
                    last_name=profile['last_name'], profile_picture=profile['profile_picture'])
        demo.hashed_password = profile['hashed_password']
        db.session.add(demo)
        db.session.flush()
        changes['demo user recreated'] += 1
    else:
        for field in ('username', 'first_name', 'last_name', 'profile_picture'):
            if getattr(demo, field) != profile[field]:
                if field == 'username':
                    _check_username_free(profile['username'], demo.id)
                setattr(demo, field, profile[field])
                changes['profile fields restored'] += 1
        if not demo.check_password(DEMO_PASSWORD):
            # Someone could only change it through the database, but the demo
            # login must keep working.
            demo.hashed_password = profile['hashed_password']
            changes['demo password restored'] += 1

    # Seed users other than the demo user, by email (only those that still exist).
    emails = ({e for r in snapshot['routes'] for e, _ in r['comments']}
              | {e for w in snapshot['workouts'] for e, _ in w['comments']}
              | {e for e, _, _ in snapshot['route_comments']}
              | {e for e, _, _ in snapshot['workout_comments']}
              | set(snapshot['following']) | set(snapshot['followers']))
    user_id = dict(db.session.execute(select(User.email, User.id).where(User.email.in_(emails))).all())
    user_id[DEMO_EMAIL] = demo.id

    # -- the demo user's own routes and workouts -----------------------------
    _sync_owned(Route, demo.id, snapshot['routes'], _route_key, Comment.route_id, 'route_id',
                user_id, changes, 'routes')
    _sync_owned(Workout, demo.id, snapshot['workouts'], _workout_key, Comment.workout_id, 'workout_id',
                user_id, changes, 'workouts')

    # -- what the demo user wrote on other people's routes / workouts -------
    for model, column, attr, specs, label in (
            (Route, Comment.route_id, 'route_id', snapshot['route_comments'], "demo's route comments"),
            (Workout, Comment.workout_id, 'workout_id', snapshot['workout_comments'], "demo's workout comments")):
        wanted = []
        for owner_email, title, body in specs:
            owner = user_id.get(owner_email)
            if owner is None or owner == demo.id:
                continue
            target = db.session.scalar(select(model.id).where(model.user_id == owner, model.title == title)
                                       .order_by(model.id).limit(1))
            if target is not None:
                wanted.append((target, body))
        existing = db.session.scalars(
            select(Comment).join(model, column == model.id)
            .where(Comment.user_id == demo.id, model.user_id != demo.id).order_by(Comment.id)).all()
        _sync_comments(existing, wanted, key=lambda c, a=attr: (getattr(c, a), c.body),
                       make=lambda target, body, a=attr: Comment(user_id=demo.id, body=body, **{a: target}),
                       changes=changes, label=label)

    # -- follows -------------------------------------------------------------
    _sync_follows(demo.id, 'follower_id', 'followed_id',
                  {user_id[e] for e in snapshot['following'] if e in user_id}, changes, 'following')
    _sync_follows(demo.id, 'followed_id', 'follower_id',
                  {user_id[e] for e in snapshot['followers'] if e in user_id}, changes, 'followers')

    db.session.flush()
    db.session.expire_all()
    return changes


def _sync_owned(model, demo_id, specs, key_of, comment_column, comment_attr, user_id, changes, label):
    """Make the demo user's rows of `model` equal the seed `specs` (and their comments)."""
    unclaimed = list(db.session.scalars(select(model).where(model.user_id == demo_id).order_by(model.id)))
    kept = []
    for spec in specs:
        candidate = model(**spec['fields'])
        if model is Route:
            candidate.waypoints = spec.get('waypoints')
        wanted_key = key_of(candidate)
        row = next((r for r in unclaimed if key_of(r) == wanted_key), None)
        if row is not None:
            unclaimed.remove(row)
        else:
            candidate.user_id = demo_id
            db.session.add(candidate)
            db.session.flush()
            row = candidate
            changes[f'{label} restored'] += 1
        kept.append((row, spec))
    for row in unclaimed:
        # ORM delete: the row's comments go with it (cascade).
        db.session.delete(row)
        changes[f'{label} removed'] += 1
    db.session.flush()

    for row, spec in kept:
        wanted = [(user_id[e], body) for e, body in spec['comments'] if e in user_id]
        existing = db.session.scalars(select(Comment).where(comment_column == row.id)
                                      .order_by(Comment.id)).all()
        _sync_comments(existing, wanted, key=lambda c: (c.user_id, c.body),
                       make=lambda uid, body, rid=row.id: Comment(user_id=uid, body=body, **{comment_attr: rid}),
                       changes=changes, label=f'comments on demo {label}')


def _check_username_free(username, demo_id):
    other = db.session.scalar(select(User.id).where(User.username == username))
    if other is not None and other != demo_id:
        raise DemoResetError(
            f'Another account (id {other}) uses the demo username {username!r}; '
            'rename it before resetting the demo account.')


def _sync_comments(existing, wanted, key, make, changes, label):
    """Make the `existing` comments equal the multiset `wanted` of (a, body)
    pairs: keep matches, delete the rest, add what is missing with make(a, body)."""
    need = Counter(wanted)
    for comment in existing:
        k = key(comment)
        if need[k] > 0:
            need[k] -= 1
        else:
            db.session.delete(comment)
            changes[f'{label} removed'] += 1
    for (a, body), count in need.items():
        for _ in range(count):
            db.session.add(make(a, body))
            changes[f'{label} restored'] += 1


def _sync_follows(demo_id, demo_column, other_column, wanted, changes, label):
    demo_col, other_col = follows.c[demo_column], follows.c[other_column]
    current = set(db.session.scalars(select(other_col).where(demo_col == demo_id)))
    for uid in current - wanted:
        db.session.execute(delete(follows).where(demo_col == demo_id, other_col == uid))
        changes[f'{label} removed'] += 1
    for uid in wanted - current:
        db.session.execute(insert(follows).values({demo_column: demo_id, other_column: uid}))
        changes[f'{label} restored'] += 1


# ---------------------------------------------------------------------------
# 3. The command
# ---------------------------------------------------------------------------
@demo_commands.command('reset')
@click.option('--dry-run', is_flag=True,
              help='Show what would change, then roll back (nothing is saved).')
def reset_command(dry_run):
    """Restore the demo user's routes, workouts, comments and follows to the seed data.

    Safe in production and safe to repeat: other users' data is not touched.
    """
    started = time.monotonic()
    stamp = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    try:
        changes = reset_demo()
        if dry_run:
            db.session.rollback()
        else:
            db.session.commit()
    except Exception:
        db.session.rollback()
        raise
    took = time.monotonic() - started
    prefix = f'[{stamp}] demo reset{" (dry run, nothing saved)" if dry_run else ""}:'
    if not changes:
        click.echo(f'{prefix} already matches the seed data ({took:.1f}s).')
        return
    summary = ', '.join(f'{name} {count}' for name, count in sorted(changes.items()))
    click.echo(f'{prefix} {summary} ({took:.1f}s).')
