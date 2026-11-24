import secrets

from flask import current_app

from app.models import db, User
from app.models.user import DEMO_EMAIL

# The demo account's password is public on purpose (the "Demo login" button).
DEMO_PASSWORD = 'password'


def seed_password():
    """
    Password for the seeded users other than the demo account.

    Locally every seed user keeps "password" (handy for testing). In
    production they get a long random password nobody knows: their emails are
    in the public repo, so "password" would let anyone log in as them. The
    demo account keeps its public password; that is its purpose.
    """
    if current_app.config.get('IS_PRODUCTION'):
        return secrets.token_urlsafe(24)
    return DEMO_PASSWORD


def seed_users():
    """Creates the demo user plus 4 other users and their friendships.

    Returns the users in a fixed order (demo first) so the other seed files can
    refer to them by position (users[0] = demo) instead of hard-coding ids.
    """
    demo = User(
        username='Demouser', email=DEMO_EMAIL, password=DEMO_PASSWORD, first_name='Demo', last_name='user',
        profile_picture='/images/seed/profile/demo.svg')
    marnie = User(
        username='marnie', email='marnie@aa.io', password=seed_password(), first_name='Marnie', last_name='Doe',
        profile_picture='/images/seed/profile/marnie.svg')
    bobbie = User(
        username='bobbie', email='bobbie@aa.io', password=seed_password(), first_name='Bobbie', last_name='Smith',
        profile_picture='/images/seed/profile/bobbie.svg')
    jimmy = User(
        username='JimmysWorld', email='jimmy@aa.io', password=seed_password(), first_name='Jimmy', last_name='Nuetron',
        profile_picture='/images/seed/profile/jimmy.svg')
    tammie = User(
        username='LambdaTammie', email='tammie@aa.io', password=seed_password(), first_name='Tammie', last_name='Lambda',
        profile_picture='/images/seed/profile/tammie.svg')


    # Insert in this order so a fresh database gives the same ids as before
    # (demo=1, marnie=2, tammie=3, bobbie=4, jimmy=5). The other seed files
    # use positions in this list (users[0] = demo), never raw ids.
    users = [demo, marnie, tammie, bobbie, jimmy]
    db.session.add_all(users)
    db.session.flush()

    # Friendships (each user's "followers" list is their friends list).
    demo.followers = [marnie, bobbie, jimmy]
    marnie.followers = [demo, bobbie, tammie]
    bobbie.followers = [marnie, demo, tammie]
    jimmy.followers = [marnie, demo]
    tammie.followers = [marnie, demo]
    db.session.commit()
    return users
