"""
POST /api/directions/preview: the live route preview while planning a route.

The browser sends the points the user placed and the travel mode; Flask asks
Mapbox with the *server* token and returns the path, distance and time. The
token therefore never reaches the browser, and the browser token (pk.) only
needs the map-display scopes.

Protected like every other write: login required, CSRF header required (the
global CSRFProtect), and a small per-user rate limit, because each preview is
one billable Directions request.
"""
import threading
import time
from collections import defaultdict, deque

from flask import Blueprint, current_app, request
from flask_login import current_user, login_required

from ..services.directions import (MAX_POINTS, PROFILES, PointsError, fetch_directions,
                                   parse_points, straight_line_m)

directions_routes = Blueprint('directions', __name__)


class RateLimiter:
    """
    At most `limit` calls per `window` seconds per key, counted in memory.

    Deliberately simple: each gunicorn worker process counts on its own, so
    the real limit is limit x workers. That is enough to stop a stuck
    frontend loop or a casual script from spending the Mapbox free tier.
    """

    def __init__(self):
        self._calls = defaultdict(deque)
        self._lock = threading.Lock()

    def hit(self, key, limit, window=60.0):
        """Record a call; return 0 when allowed, else seconds until the next one is."""
        now = time.monotonic()
        with self._lock:
            calls = self._calls[key]
            while calls and calls[0] <= now - window:
                calls.popleft()
            if len(calls) >= limit:
                return max(1, int(calls[0] + window - now) + 1)
            calls.append(now)
            return 0

    def reset(self):
        with self._lock:
            self._calls.clear()


preview_limiter = RateLimiter()


@directions_routes.route('/preview', methods=['POST'])
@login_required
def preview():
    """
    Path for a route being planned.
    Body: {"mode": "WALKING" | "BICYCLING" | "DRIVING", "points": [{"lat", "lng"}, ...]}
    (2-25 points: start, waypoints, finish). Answer: {"routed": true,
    "polyline", "precision", "distanceM", "durationS"} or, when no path is
    available, {"routed": false, "reason", "distanceM" (straight lines)}.
    """
    retry_after = preview_limiter.hit(current_user.id, current_app.config['DIRECTIONS_PREVIEW_PER_MINUTE'])
    if retry_after:
        return ({'errors': ['Too many route previews, please wait a moment.']}, 429,
                {'Retry-After': str(retry_after)})

    body = request.get_json(silent=True) or {}
    mode = str(body.get('mode') or '').upper()
    if mode not in PROFILES:
        return {'errors': [f'mode : must be one of {", ".join(PROFILES)}']}, 400
    try:
        points = parse_points(body.get('points'))
    except PointsError as error:
        return {'errors': [f'points : {error} (max {MAX_POINTS})']}, 400

    straight = straight_line_m(points)
    if not current_app.config.get('MAPBOX_SERVER_TOKEN'):
        return {'routed': False, 'reason': 'not_configured', 'distanceM': straight, 'durationS': None}
    result = fetch_directions(points, mode)
    if result is None:
        return {'routed': False, 'reason': 'no_route', 'distanceM': straight, 'durationS': None}
    return {
        'routed': True,
        'polyline': result['polyline'],
        'precision': result['precision'],
        'distanceM': result['distance_m'],
        'durationS': result['duration_s'],
    }
