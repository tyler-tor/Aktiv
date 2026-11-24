// Small geometry helpers that need no map library.

const EARTH_RADIUS_M = 6371008.8;
const toRad = (deg) => (deg * Math.PI) / 180;

// Great-circle distance in metres between two {lat, lng} points.
export const haversineM = (a, b) => {
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2
        + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
};

// Length in metres of the straight lines joining the points in order. Used
// when no routed path is available (the server has no directions token).
export const straightLineM = (points) => {
    let total = 0;
    for (let i = 1; i < points.length; i += 1) total += haversineM(points[i - 1], points[i]);
    return Math.round(total * 10) / 10;
};

// [west, south, east, north] around the points, for map.fitBounds(). A
// single point gets a small box so the map does not zoom in all the way.
export const boundsOf = (points) => {
    if (!points.length) return null;
    let west = Infinity; let south = Infinity; let east = -Infinity; let north = -Infinity;
    points.forEach(({ lat, lng }) => {
        west = Math.min(west, lng); east = Math.max(east, lng);
        south = Math.min(south, lat); north = Math.max(north, lat);
    });
    if (west === east && south === north) {
        const pad = 0.01;
        return [[west - pad, south - pad], [east + pad, north + pad]];
    }
    return [[west, south], [east, north]];
};

// A route's points (start, waypoints..., finish) as the fields the routes API expects.
export const pointsPayload = (points) => ({
    start_lat: points[0].lat,
    start_lng: points[0].lng,
    end_lat: points[points.length - 1].lat,
    end_lng: points[points.length - 1].lng,
    waypoints: points.slice(1, -1),
});

// A stored route's points in travel order.
export const routePoints = (route) => (
    route ? [route.startingPoint, ...(route.waypoints || []), route.endingPoint] : []);
