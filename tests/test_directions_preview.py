"""POST /api/directions/preview: login, CSRF, validation, rate limit, fallbacks."""
import pytest

from app.api.directions_routes import preview_limiter
from app.services import directions
from tests.conftest import login, make_user
from tests.test_directions import OK_ANSWER, TOKEN, FakeMapbox

POINTS = [{'lat': 39.37, 'lng': -104.86}, {'lat': 39.38, 'lng': -104.83}, {'lat': 39.40, 'lng': -104.80}]


@pytest.fixture(autouse=True)
def clean_limiter():
    preview_limiter.reset()
    yield
    preview_limiter.reset()


@pytest.fixture
def fake(monkeypatch):
    fake = FakeMapbox()
    monkeypatch.setattr(directions, '_http_get_json', fake)
    return fake


@pytest.fixture
def user_client(client):
    make_user()
    login(client)
    return client


def test_login_required(client, fake):
    # (Flask-Login sends anonymous users to /api/auth/unauthorized, a JSON 401.)
    response = client.post('/api/directions/preview', json={'mode': 'WALKING', 'points': POINTS},
                           follow_redirects=True)
    assert response.status_code == 401
    assert fake.urls == []


def test_routed_preview(app, user_client, fake):
    app.config['MAPBOX_SERVER_TOKEN'] = TOKEN
    body = user_client.post('/api/directions/preview', json={'mode': 'BICYCLING', 'points': POINTS}).get_json()
    assert body == {'routed': True, 'polyline': OK_ANSWER['routes'][0]['geometry'], 'precision': 6,
                    'distanceM': 1234.6, 'durationS': 600}
    assert '/cycling/' in fake.urls[0]
    # The token never comes back to the browser.
    assert TOKEN not in str(body)


def test_without_token_returns_a_straight_line_estimate(user_client, fake):
    body = user_client.post('/api/directions/preview', json={'mode': 'WALKING', 'points': POINTS}).get_json()
    assert body['routed'] is False and body['reason'] == 'not_configured'
    assert 4000 < body['distanceM'] < 7000 and body['durationS'] is None
    assert fake.urls == []


def test_mapbox_failure_falls_back(app, user_client, fake):
    app.config['MAPBOX_SERVER_TOKEN'] = TOKEN
    fake.answer = {'code': 'NoRoute', 'routes': []}
    body = user_client.post('/api/directions/preview', json={'mode': 'WALKING', 'points': POINTS}).get_json()
    assert body['routed'] is False and body['reason'] == 'no_route'


@pytest.mark.parametrize('payload', [
    {'mode': 'FLYING', 'points': POINTS},
    {'mode': 'WALKING', 'points': POINTS[:1]},
    {'mode': 'WALKING', 'points': [{'lat': 100, 'lng': 0}] * 2},
    {'mode': 'WALKING', 'points': POINTS * 9},
    {'mode': 'WALKING'},
])
def test_validation(user_client, fake, payload):
    assert user_client.post('/api/directions/preview', json=payload).status_code == 400
    assert fake.urls == []


def test_rate_limit(app, user_client, fake):
    app.config['DIRECTIONS_PREVIEW_PER_MINUTE'] = 3
    for _ in range(3):
        assert user_client.post('/api/directions/preview', json={'mode': 'WALKING', 'points': POINTS}).status_code == 200
    response = user_client.post('/api/directions/preview', json={'mode': 'WALKING', 'points': POINTS})
    assert response.status_code == 429
    assert int(response.headers['Retry-After']) >= 1


def test_csrf_is_required_when_enabled(app, user_client, fake):
    app.config['WTF_CSRF_ENABLED'] = True
    response = user_client.post('/api/directions/preview', json={'mode': 'WALKING', 'points': POINTS})
    assert response.status_code == 400
    assert 'CSRF' in response.get_json()['errors'][0]
    token = user_client.get_cookie('csrf_token').value
    response = user_client.post('/api/directions/preview', json={'mode': 'WALKING', 'points': POINTS},
                                headers={'X-CSRFToken': token})
    assert response.status_code == 200
