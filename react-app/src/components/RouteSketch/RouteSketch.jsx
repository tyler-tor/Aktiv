import React, { useMemo } from 'react';
import { decodePolyline, projectPoints } from '../../utils/polyline';
import './RouteSketch.css';

const WIDTH = 480;
const HEIGHT = 270;

// A small drawing of a route: the stored path (decoded from the polyline the
// server stores; or, for routes saved without one, dashed straight lines
// through start, waypoints and finish) on a soft grid, with a filled dot at
// the start and a ring at the finish. It is plain SVG built from data we
// already have, so it needs no map library, no token and no network: the
// activity feed can show dozens of these instantly, and it stands in for the
// map when the map cannot load.
function RouteSketch({ polyline, precision, start, end, waypoints, title, kind = 'route' }) {
    const { path, from, to, approximate } = useMemo(() => {
        const decoded = decodePolyline(polyline, precision);
        const approximate = decoded.length < 2;
        const points = approximate ? [start, ...(waypoints || []), end].filter(Boolean) : decoded;
        const projected = projectPoints(points, WIDTH, HEIGHT);
        return { path: projected.path, from: projected.start, to: projected.end, approximate };
    }, [polyline, precision, start, end, waypoints]);

    return (
        <svg className={`route-sketch route-sketch--${kind}`} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            role="img" aria-label={title ? `Sketch of the route ${title}` : 'Sketch of the route'}
            preserveAspectRatio="xMidYMid slice">
            <defs>
                <pattern id="route-sketch-grid" width="30" height="30" patternUnits="userSpaceOnUse">
                    <path d="M30 0H0V30" className="route-sketch__grid" />
                </pattern>
            </defs>
            <rect width={WIDTH} height={HEIGHT} className="route-sketch__bg" />
            <rect width={WIDTH} height={HEIGHT} fill="url(#route-sketch-grid)" />
            {path && (
                <>
                    <path d={path} className="route-sketch__halo" />
                    <path d={path} className={`route-sketch__line${approximate ? ' route-sketch__line--approx' : ''}`} />
                </>
            )}
            {from && <circle cx={from.x} cy={from.y} r="7" className="route-sketch__start" />}
            {to && <circle cx={to.x} cy={to.y} r="7" className="route-sketch__end" />}
        </svg>
    );
}

export default React.memo(RouteSketch);
