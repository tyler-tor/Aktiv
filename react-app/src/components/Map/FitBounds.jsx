import { useEffect } from 'react';
import { useMap } from 'react-map-gl/mapbox';
import { boundsOf } from '../../utils/geo';

// Child of <BaseMap>: frames the map around `points` ([{lat, lng}]) when they
// change (for example after the route is edited). Renders nothing.
// (initialViewState only applies when a map is first created; BaseMap reuses
// one map between pages, so the framing is done here explicitly.)
export default function FitBounds({ points, padding = 48 }) {
    const { current: map } = useMap();
    const key = points.map((p) => `${p.lat},${p.lng}`).join(';');

    useEffect(() => {
        const bounds = boundsOf(points);
        if (map && bounds) map.fitBounds(bounds, { padding, duration: 0, maxZoom: 15 });
        // `key` stands for the points' values
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [map, key, padding]);

    return null;
}
