"""Server-side route paths from the Mapbox Directions API (HTTP is faked)."""
import io
import logging
import urllib.error
import urllib.parse

import pytest

from app.models import Route, db
from app.services import directions
from tests.conftest import login, make_user

TOKEN = 'sk.test-secret-token'
OK_ANSWER = {
    'code': 'Ok',
    'routes': [{'geometry': 'abc_polyline6', 'distance': 1234.56, 'duration': 600.4}],
    'waypoints': [],
}


class FakeMapbox:
    """Stands in for directions._http_get_json and records the URLs asked for."""

    def __init__(self, answer=OK_ANSWER, error=None):
        self.answer, self.error, self.urls = answer, error, []

    def __call__(self, url, timeout=None):
        self.urls.append(url)
        if self.error:
            raise self.error
        return self.answer

    def parsed(self, index=-1):
        url = urllib.parse.urlsplit(self.urls[index])
        return url.path, urllib.parse.parse_qs(url.query)


@pytest.fixture
def fake(monkeypatch):
    fake = FakeMapbox()
    monkeypatch.setattr(directions, '_http_get_json', fake)
    return fake


@pytest.fixture
def with_token(app):
    app.config['MAPBOX_SERVER_TOKEN'] = TOKEN
    return app


ROUTE = {
    'title': 'Loop', 'description': 'Around the lake', 'image_url': '/images/x.svg',
    'start_lat': 39.37, 'start_lng': -104.86, 'end_lat': 39.40, 'end_lng': -104.80,
    'traveling_mode': 'BICYCLING', 'distance_m': 5000, 'duration_s': 900,
}


def test_no_token_means_no_request(app, fake):
    assert directions.fetch_directions([(1, 2), (3, 4)], 'WALKING') is None
    assert fake.urls == []


def test_success_builds_the_request_and_parses_the_answer(with_token, fake):
    result = directions.fetch_directions([(39.5, -105.1), (39.6, -105.2), (39.7, -105.3)], 'bicycling')
    assert result == {'polyline': 'abc_polyline6', 'precision': 6,
                      'distance_m': 1234.6, 'duration_s': 600}
    path, query = fake.parsed()
    # Profile from the travel mode, coordinates as lng,lat separated by ";".
    assert path == '/directions/v5/mapbox/cycling/-105.100000,39.500000;-105.200000,39.600000;-105.300000,39.700000'
    assert query['geometries'] == ['polyline6']
    assert query['overview'] == ['full']
    assert query['access_token'] == [TOKEN]


@pytest.mark.parametrize('mode, profile', [('WALKING', 'walking'), ('BICYCLING', 'cycling'),
                                           ('DRIVING', 'driving')])
def test_profiles(with_token, fake, mode, profile):
    directions.fetch_directions([(1, 2), (3, 4)], mode)
    assert fake.parsed()[0].startswith(f'/directions/v5/mapbox/{profile}/')


def test_unsupported_mode_or_too_many_points(with_token, fake):
    assert directions.fetch_directions([(1, 2), (3, 4)], 'SWIMMING') is None
    assert directions.fetch_directions([(1, 2)] * 26, 'WALKING') is None
    assert fake.urls == []


def test_no_route_answer(with_token, fake):
    fake.answer = {'code': 'NoRoute', 'routes': []}
    assert directions.fetch_directions([(1, 2), (3, 4)], 'WALKING') is None


def test_http_error_is_handled_and_the_token_is_never_logged(with_token, fake, caplog):
    fake.error = urllib.error.HTTPError('https://api.mapbox.com/...', 401, 'Unauthorized', {}, io.BytesIO(b'{}'))
    with caplog.at_level(logging.WARNING):
        assert directions.fetch_directions([(1, 2), (3, 4)], 'WALKING') is None
    assert 'HTTP 401' in caplog.text
    assert TOKEN not in caplog.text


def test_network_error_is_handled(with_token, fake, caplog):
    fake.error = TimeoutError()
    with caplog.at_level(logging.WARNING):
        assert directions.fetch_directions([(1, 2), (3, 4)], 'WALKING') is None
    assert 'TimeoutError' in caplog.text and TOKEN not in caplog.text


def test_parse_points():
    assert directions.parse_points([{'lat': '1.5', 'lng': 2}, {'lat': 3, 'lng': 4}]) == [(1.5, 2.0), (3.0, 4.0)]
    for bad in (None, 'x', [{'lat': 1, 'lng': 2}], [{'lat': 91, 'lng': 0}] * 2,
                [{'lat': 'nan', 'lng': 0}] * 2, [{'lat': 1}] * 2, [{'lat': 1, 'lng': 2}] * 26):
        with pytest.raises(directions.PointsError):
            directions.parse_points(bad)


def test_create_route_stores_the_mapbox_path(with_token, client, fake):
    make_user(); login(client)
    response = client.post('/api/routes/', json={**ROUTE, 'waypoints': [{'lat': 39.38, 'lng': -104.83}]})
    assert response.status_code == 200, response.get_json()
    body = response.get_json()
    assert body['polyline'] == 'abc_polyline6' and body['polylinePrecision'] == 6
    assert body['distanceM'] == 1234.6 and body['durationS'] == 600
    assert body['waypoints'] == [{'lat': 39.38, 'lng': -104.83}]
    # start, waypoint, finish in that order
    assert fake.parsed()[0].endswith('-104.860000,39.370000;-104.830000,39.380000;-104.800000,39.400000')


def test_create_route_without_token_keeps_the_client_numbers(client, fake):
    make_user(); login(client)
    body = client.post('/api/routes/', json=ROUTE).get_json()
    assert body['polyline'] is None and body['distanceM'] == 5000 and body['waypoints'] == []
    assert fake.urls == []


def test_bad_waypoints_and_mode_are_rejected(with_token, client, fake):
    make_user(); login(client)
    assert client.post('/api/routes/', json={**ROUTE, 'waypoints': [{'lat': 'x'}]}).status_code == 400
    assert client.post('/api/routes/', json={**ROUTE, 'waypoints': [{'lat': 1, 'lng': 2}] * 24}).status_code == 400
    assert client.post('/api/routes/', json={**ROUTE, 'traveling_mode': 'TELEPORT'}).status_code == 400
    assert fake.urls == []


def test_update_asks_again_only_when_the_shape_changes(with_token, client, fake):
    make_user(); login(client)
    route_id = client.post('/api/routes/', json=ROUTE).get_json()['id']
    assert len(fake.urls) == 1
    # Same points, new title: no new lookup.
    client.put(f'/api/routes/{route_id}', json={**ROUTE, 'title': 'Renamed'})
    assert len(fake.urls) == 1
    # A waypoint added: new lookup.
    body = client.put(f'/api/routes/{route_id}', json={**ROUTE, 'waypoints': [{'lat': 39.39, 'lng': -104.82}]}).get_json()
    assert len(fake.urls) == 2 and body['waypoints'] == [{'lat': 39.39, 'lng': -104.82}]
    # waypoints not sent: kept as they are.
    body = client.put(f'/api/routes/{route_id}', json={**ROUTE, 'title': 'Again'}).get_json()
    assert body['waypoints'] == [{'lat': 39.39, 'lng': -104.82}] and len(fake.urls) == 2


def _legacy_route(user, polyline='old_precision5'):
    route = Route(user_id=user.id, title='Old', description='d', image_url='/x.svg',
                  start_lat=1, start_lng=2, end_lat=3, end_lng=4, traveling_mode='WALKING',
                  distance_m=10, encoded_polyline=polyline, polyline_precision=5)
    db.session.add(route)
    db.session.commit()
    return route


def test_backfill_needs_a_token(app, fake):
    _legacy_route(make_user())
    result = app.test_cli_runner().invoke(args=['directions', 'backfill'])
    assert result.exit_code != 0 and 'MAPBOX_SERVER_TOKEN' in result.output
    dry = app.test_cli_runner().invoke(args=['directions', 'backfill', '--dry-run'])
    assert '1 route(s) would be looked up' in dry.output


def test_backfill_recomputes_legacy_paths(with_token, fake):
    user = make_user()
    route = _legacy_route(user)
    current = _legacy_route(user, polyline='already6')
    current.polyline_precision = 6
    db.session.commit()
    result = with_token.test_cli_runner().invoke(args=['directions', 'backfill'])
    assert 'Updated 1 route(s), 0 without a result' in result.output
    db.session.refresh(route)
    assert route.encoded_polyline == 'abc_polyline6' and route.polyline_precision == 6


def test_backfill_failure_keeps_the_old_path(with_token, fake):
    route = _legacy_route(make_user())
    fake.answer = {'code': 'NoRoute', 'routes': []}
    result = with_token.test_cli_runner().invoke(args=['directions', 'backfill'])
    assert '1 without a result' in result.output
    db.session.refresh(route)
    assert route.encoded_polyline == 'old_precision5' and route.polyline_precision == 5


def test_route_list_includes_paths_only_when_asked(with_token, client, fake):
    """The Routes page asks for ?paths=1 to draw each route's real path; the
    home map's plain list leaves the paths out to stay small."""
    make_user(); login(client)
    client.post('/api/routes/', json=ROUTE)
    plain = client.get('/api/routes/').get_json()['routes']
    assert plain and all('polyline' not in r for r in plain)
    with_paths = client.get('/api/routes/?paths=1').get_json()['routes']
    assert with_paths[0]['polyline'] == 'abc_polyline6'
    assert with_paths[0]['polylinePrecision'] == 6
