import React, { useMemo, useState } from 'react';
import RouteSketch from './RouteSketch';
import { staticRouteMapUrl } from '../../utils/staticMap';

// A route card's picture: the route on a small Outdoors map image (Mapbox
// Static Images, with Mapbox's logo and attribution in the image, as their
// terms require). Falls back to the plain SVG sketch when there is no token
// or the image fails to load (token rejected, offline, ...).
function RouteMapImage({ route }) {
    const url = useMemo(() => staticRouteMapUrl(route), [route]);
    const [failed, setFailed] = useState(false);

    const sketch = (
        <RouteSketch polyline={route.polyline} precision={route.polylinePrecision} start={route.startingPoint}
            end={route.endingPoint} waypoints={route.waypoints} title={route.title} />
    );
    if (!url || failed) return sketch;

    return (
        <img src={url} alt={`Map of the route ${route.title}`} width={480} height={270}
            loading="lazy" decoding="async" onError={() => setFailed(true)} />
    );
}

export default React.memo(RouteMapImage);
