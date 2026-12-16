"""Settings page endpoints: edit profile, change password, delete account.
The shared demo account can see its details but can't change any of them."""
import pytest

from app.models import Comment, Route, User, Workout, db
from app.models.user import follows
from app.seeds import seed_demo_data
from tests.conftest import login, make_user

PROFILE = {'username': 'newname', 'email': 'new@example.com',
           'first_name': 'New', 'last_name': 'Name'}


def _owned_things(user, other):
    route = Route(user_id=user.id, title='R', description='d', image_url='/x.svg', start_lat=1,
                  start_lng=2, end_lat=3, end_lng=4, traveling_mode='WALKING', distance_m=10)
    workout = Workout(user_id=user.id, title='W', description='d', type='running',
                      distance_m=10, duration_s=60, image_url='/x.svg')
    other_route = Route(user_id=other.id, title='O', description='d', image_url='/x.svg',
                        start_lat=1, start_lng=2, end_lat=3, end_lng=4,
                        traveling_mode='WALKING', distance_m=10)
    db.session.add_all([route, workout, other_route])
    db.session.commit()
    db.session.add_all([
        Comment(user_id=user.id, route_id=other_route.id, body='mine on theirs'),
        Comment(user_id=other.id, route_id=route.id, body='theirs on mine'),
    ])
    user.followers.append(other)
    other.followers.append(user)
    db.session.commit()
    return other_route.id


# --- profile ---------------------------------------------------------------

def test_update_profile(client, app):
    make_user()
    login(client)
    response = client.put('/api/auth/profile', json=PROFILE)
    assert response.status_code == 200, response.get_json()
    body = response.get_json()
    assert (body['username'], body['email'], body['firstName'], body['lastName']) == \
        ('newname', 'new@example.com', 'New', 'Name')
    # Logging in with the new email works.
    client.post('/api/auth/logout')
    login(client, email='new@example.com')


def test_saving_unchanged_profile_is_not_a_duplicate(client, app):
    make_user()
    login(client)
    response = client.put('/api/auth/profile', json={
        'username': 'runner', 'email': 'runner@example.com',
        'first_name': 'Test', 'last_name': 'User'})
    assert response.status_code == 200, response.get_json()


@pytest.mark.parametrize('field,value', [('username', 'taken'), ('email', 'taken@example.com')])
def test_profile_rejects_someone_elses_username_or_email(client, app, field, value):
    make_user()
    make_user(username='taken', email='taken@example.com')
    login(client)
    response = client.put('/api/auth/profile', json={**PROFILE, field: value})
    assert response.status_code == 400
    assert any(error.startswith(field) for error in response.get_json()['errors'])


def test_profile_validates_fields(client, app):
    make_user()
    login(client)
    response = client.put('/api/auth/profile', json={**PROFILE, 'email': 'nope', 'first_name': ''})
    assert response.status_code == 400
    errors = ' '.join(response.get_json()['errors'])
    assert 'email' in errors and 'first_name' in errors


# --- password --------------------------------------------------------------

def test_change_password(client, app):
    make_user()
    login(client)
    response = client.put('/api/auth/password', json={
        'current_password': 'password', 'new_password': 'brand-new-pass'})
    assert response.status_code == 200, response.get_json()
    client.post('/api/auth/logout')
    assert client.post('/api/auth/login', json={
        'email': 'runner@example.com', 'password': 'password'}).status_code == 401
    login(client, password='brand-new-pass')


def test_change_password_needs_the_current_one(client, app):
    make_user()
    login(client)
    response = client.put('/api/auth/password', json={
        'current_password': 'wrong', 'new_password': 'brand-new-pass'})
    assert response.status_code == 400
    assert db.session.scalar(db.select(User)).check_password('password')


def test_new_password_minimum_length(client, app):
    make_user()
    login(client)
    response = client.put('/api/auth/password', json={
        'current_password': 'password', 'new_password': 'short'})
    assert response.status_code == 400


# --- delete ----------------------------------------------------------------

def test_delete_account_removes_everything_it_owns(client, app):
    user = make_user()
    other = make_user(username='other', email='other@example.com')
    other_route_id = _owned_things(user, other)
    login(client)
    response = client.delete('/api/auth/account', json={'password': 'password'})
    assert response.status_code == 200, response.get_json()

    assert db.session.scalar(db.select(User).where(User.email == 'runner@example.com')) is None
    assert db.session.query(Workout).count() == 0
    # Only the other user's route is left, with no comments from either side
    # tied to the deleted user.
    assert [r.id for r in db.session.query(Route).all()] == [other_route_id]
    assert db.session.query(Comment).count() == 0
    assert db.session.execute(db.select(follows)).all() == []
    # Logged out afterwards.
    assert client.get('/api/auth/').get_json() == {'errors': ['Unauthorized']}


def test_delete_account_needs_the_password(client, app):
    make_user()
    login(client)
    response = client.delete('/api/auth/account', json={'password': 'wrong'})
    assert response.status_code == 400
    assert db.session.query(User).count() == 1


# --- demo account ----------------------------------------------------------

@pytest.mark.parametrize('method,url,body', [
    ('put', '/api/auth/profile', PROFILE),
    ('put', '/api/auth/password', {'current_password': 'password', 'new_password': 'brand-new-pass'}),
    ('put', '/api/auth/profile-picture', {'profile_picture': 'https://example.com/x.png'}),
    ('delete', '/api/auth/account', {'password': 'password'}),
])
def test_demo_account_is_read_only(client, app, method, url, body):
    seed_demo_data()
    login(client, email='demo@aa.io')
    before = client.get('/api/auth/').get_json()
    response = getattr(client, method)(url, json=body)
    assert response.status_code == 403
    assert 'read-only' in response.get_json()['errors'][0]
    after = client.get('/api/auth/').get_json()
    assert after == before
    assert db.session.scalar(db.select(User).where(User.email == 'demo@aa.io')).check_password('password')


@pytest.mark.parametrize('method,url', [
    ('put', '/api/auth/profile'), ('put', '/api/auth/password'), ('delete', '/api/auth/account')])
def test_settings_need_login(client, app, method, url):
    assert getattr(client, method)(url, json={}, follow_redirects=True).status_code == 401
