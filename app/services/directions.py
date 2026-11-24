"""
Route paths from the Mapbox Directions API, asked for by the server.

When a route is created or edited, Flask asks Mapbox once for the real path
through the route's points (start, optional waypoints, finish) and stores
the result on the route: the encoded polyline (the line to draw), the
distance in metres and the time in seconds. Pages then draw the stored line;
browsers never call the Directions API themselves.

Needs MAPBOX_SERVER_TOKEN: a *secret* token (sk.…) that is separate from the
public browser token (pk.…). A browser token is protected by URL
restrictions, which work by checking the Referer header that browsers send;
a server sends no Referer, so the server token cannot be URL-restricted and
must stay secret (SSM Parameter Store in production, .env locally). It is
only read here and never sent to the browser or written to logs.

Without the token, or when Mapbox answers with an error, nothing is stored
and the app falls back to a straight line between the points.

Geometry format: "polyline6", the standard encoded polyline algorithm with
six decimal places instead of five (about 10 cm instead of about 1 m). The
precision is stored next to each polyline (routes.polyline_precision), so
paths stored earlier with precision 5 still decode correctly.
"""
import json
import logging
import math
import urllib.error
import urllib.parse
import urllib.request

import click
from flask import current_app
from flask.cli import AppGroup

log = logging.getLogger(__name__)

DIRECTIONS_URL = 'https://api.mapbox.com/directions/v5/mapbox'
TIMEOUT_SECONDS = 5
POLYLINE_PRECISION = 6
# Mapbox accepts up to 25 coordinates per request for these profiles.
MAX_POINTS = 25
# The route's traveling_mode (stored upper case) -> Mapbox routing profile.
PROFILES = {'WALKING': 'walking', 'BICYCLING': 'cycling', 'DRIVING': 'driving'}


class PointsError(ValueError):
    """The list of points sent by a client is not usable."""


def parse_points(raw, min_points=2):
    """
    Validate a list of {"lat": .., "lng": ..} objects from a JSON body.
    Returns a list of (lat, lng) float tuples or raises PointsError.
    """
    if not isinstance(raw, list):
        raise PointsError('points must be a list of {lat, lng} objects')
    if not min_points <= len(raw) <= MAX_POINTS:
        raise PointsError(f'between {min_points} and {MAX_POINTS} points are needed')
    points = []
    for item in raw:
        try:
            lat, lng = float(item['lat']), float(item['lng'])
        except (TypeError, KeyError, ValueError):
            raise PointsError('every point needs numeric lat and lng') from None
        if not (math.isfinite(lat) and math.isfinite(lng)
                and -90 <= lat <= 90 and -180 <= lng <= 180):
            raise PointsError('lat must be -90..90 and lng -180..180')
        points.append((lat, lng))
    return points


def _http_get_json(url, timeout=TIMEOUT_SECONDS):
    """GET a URL and parse the JSON answer (a separate function so tests can replace it)."""
    with urllib.request.urlopen(url, timeout=timeout) as response:  # noqa: S310 (fixed https URL)
        return json.loads(response.read().decode('utf-8'))


def fetch_directions(points, mode, token=None):
    """
    Ask Mapbox for the path through `points` (a list of (lat, lng) pairs, at
    least 2) for the travel `mode` (WALKING / BICYCLING / DRIVING).

    Returns {'polyline': str, 'precision': 6, 'distance_m': float,
    'duration_s': int}, or None when there is no server token, the mode is
    unsupported, the request fails or Mapbox finds no route.
    Never raises, never logs the token.
    """
    token = token or current_app.config.get('MAPBOX_SERVER_TOKEN')
    profile = PROFILES.get(str(mode).upper())
    if not token or not profile or not 2 <= len(points) <= MAX_POINTS:
        return None
    # Mapbox wants "lng,lat" pairs separated by ";" (longitude first!).
    coordinates = ';'.join(f'{lng:.6f},{lat:.6f}' for lat, lng in points)
    query = urllib.parse.urlencode({
        'geometries': 'polyline6',
        'overview': 'full',  # the whole path, not a simplified one
        'access_token': token,
    })
    url = f'{DIRECTIONS_URL}/{profile}/{urllib.parse.quote(coordinates, safe=",;.-")}?{query}'
    try:
        data = _http_get_json(url)
        if data.get('code') != 'Ok' or not data.get('routes'):
            log.warning('Directions lookup returned code %s', data.get('code'))
            return None
        route = data['routes'][0]
        return {
            'polyline': route['geometry'],
            'precision': POLYLINE_PRECISION,
            'distance_m': round(float(route['distance']), 1),
            'duration_s': int(round(float(route['duration']))),
        }
    except urllib.error.HTTPError as error:
        # 401 bad token, 422 invalid input / too far apart, 429 rate limited.
        # (str(error) would not contain the URL, but only the status is logged.)
        log.warning('Directions lookup failed with HTTP %s', error.code)
        return None
    except Exception as error:  # network error, timeout, bad JSON, unexpected shape ...
        log.warning('Directions lookup failed: %s', type(error).__name__)
        return None


def haversine_m(a, b):
    """Great-circle distance in metres between two (lat, lng) points."""
    lat1, lng1, lat2, lng2 = map(math.radians, (*a, *b))
    h = (math.sin((lat2 - lat1) / 2) ** 2
         + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2)
    return 2 * 6371008.8 * math.asin(math.sqrt(h))


def straight_line_m(points):
    """Length in metres of the straight lines joining the points in order."""
    return round(sum(haversine_m(a, b) for a, b in zip(points, points[1:])), 1)


def route_points(route):
    """A route's points in travel order: start, waypoints, finish."""
    middle = [(p['lat'], p['lng']) for p in (route.waypoints or [])]
    return [(route.start_lat, route.start_lng), *middle, (route.end_lat, route.end_lng)]


def apply_directions(route, keep_on_failure=False):
    """
    Fill route.encoded_polyline / polyline_precision / distance_m /
    duration_s from Mapbox. If the lookup fails the polyline is cleared (an
    old line would be wrong for new points) and the client-supplied distance
    stays; keep_on_failure=True leaves the route untouched instead (backfill:
    the points did not change, so the old line is still right).
    Returns True when a path was stored.
    """
    result = fetch_directions(route_points(route), route.traveling_mode)
    if result is None:
        if not keep_on_failure:
            route.encoded_polyline = None
        return False
    route.encoded_polyline = result['polyline']
    route.polyline_precision = result['precision']
    route.distance_m = result['distance_m']
    route.duration_s = result['duration_s']
    return True


directions_commands = AppGroup('directions', help='Route path (Mapbox Directions) helpers.')


@directions_commands.command('backfill')
@click.option('--all', 'redo_all', is_flag=True,
              help='Recompute every route, not only those without a current path.')
@click.option('--dry-run', is_flag=True, help='Only count the routes that would be looked up.')
def backfill(redo_all, dry_run):
    """
    Store the Mapbox path of every route that has none, or whose stored path
    has the older precision 5 (from the previous map provider).
    Needs MAPBOX_SERVER_TOKEN. Each route is one Directions request.
    """
    from app.models import Route, db
    stmt = db.select(Route)
    if not redo_all:
        stmt = stmt.where(db.or_(Route.encoded_polyline.is_(None),
                                 Route.polyline_precision != POLYLINE_PRECISION))
    routes = db.session.scalars(stmt.order_by(Route.id)).all()
    if dry_run:
        click.echo(f'{len(routes)} route(s) would be looked up.')
        return
    if not current_app.config.get('MAPBOX_SERVER_TOKEN'):
        raise click.ClickException('MAPBOX_SERVER_TOKEN is not set.')
    done = failed = 0
    for route in routes:
        if apply_directions(route, keep_on_failure=True):
            done += 1
        else:
            failed += 1
        db.session.commit()
    click.echo(f'Updated {done} route(s), {failed} without a result.')
