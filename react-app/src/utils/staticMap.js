// URL of a small Outdoors map image with a route drawn on it (Mapbox Static
// Images API), used behind the route cards on the Routes and Activity pages.
// The browser loads it with the same public token as the interactive maps,
// so the token's URL restriction applies (Mapbox checks the page's address).
// Static images are billed separately from map loads (free tier: 50,000 a
// month) and are cached by the browser.
import { MAPBOX_TOKEN, MAP_STYLE } from '../config';
import { decodePolyline } from './polyline';

// Mapbox refuses request URLs longer than 8,192 characters. Leave room for
// the style, size, token and markers.
const MAX_PATH_CHARS = 6500;

// Encodes [{lat, lng}] as a precision-5 encoded polyline (the format the
// Static Images API's path overlay expects).
export const encodePolyline = (points, precision = 5) => {
    const factor = 10 ** precision;
    let lastLat = 0;
    let lastLng = 0;
    let out = '';
    const encodeValue = (value) => {
        let v = value < 0 ? ~(value << 1) : value << 1;
        let chunk = '';
        while (v >= 0x20) {
            chunk += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
            v >>= 5;
        }
        return chunk + String.fromCharCode(v + 63);
    };
    points.forEach(({ lat, lng }) => {
        const la = Math.round(lat * factor);
        const ln = Math.round(lng * factor);
        out += encodeValue(la - lastLat) + encodeValue(ln - lastLng);
        lastLat = la;
        lastLng = ln;
    });
    return out;
};

// Keeps every n-th point (and always the last) until the encoded path fits.
// Card images are small, so dropping detail is invisible at that size.
const fitPath = (points) => {
    let step = 1;
    for (;;) {
        const kept = points.filter((_, i) => i % step === 0 || i === points.length - 1);
        const encoded = encodeURIComponent(encodePolyline(kept));
        if (encoded.length <= MAX_PATH_CHARS || kept.length <= 2) return encoded;
        step *= 2;
    }
};

const pin = (color, { lat, lng }) => `pin-s+${color}(${lng.toFixed(5)},${lat.toFixed(5)})`;

// route: a route from the API (polyline/polylinePrecision, startingPoint,
// waypoints, endingPoint). Returns null when there is no token or no points.
export const staticRouteMapUrl = (route, { width = 480, height = 270 } = {}) => {
    if (!MAPBOX_TOKEN || !route) return null;
    const decoded = decodePolyline(route.polyline, route.polylinePrecision);
    const points = decoded.length >= 2
        ? decoded
        : [route.startingPoint, ...(route.waypoints || []), route.endingPoint].filter(Boolean);
    if (points.length < 2) return null;

    const path = fitPath(points);
    const overlays = [
        `path-7+ffffff-0.9(${path})`,          // white casing, like the live map
        `path-4+3b2fd9-1(${path})`,            // --accent
        pin('3b2fd9', points[0]),
        pin('14103f', points[points.length - 1]),
    ];
    // Without the casing if the URL would be too long.
    let overlayText = overlays.join(',');
    if (overlayText.length > MAX_PATH_CHARS + 400) overlayText = overlays.slice(1).join(',');

    const style = MAP_STYLE.replace('mapbox://styles/', '');
    return `https://api.mapbox.com/styles/v1/${style}/static/${overlayText}/auto/${width}x${height}@2x`
        + `?padding=36&access_token=${encodeURIComponent(MAPBOX_TOKEN)}`;
};
