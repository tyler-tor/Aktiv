import React, { useMemo } from 'react';
import { Layer, Source } from 'react-map-gl/mapbox';
import { MAP_COLORS } from '../../theme';

// A route drawn on a <BaseMap>: one GeoJSON source holding a LineString, and
// two line layers on top of each other (a wider white casing so the line
// stands out on any terrain, then the accent-coloured line).
//
// points: [{lat, lng}, ...] in travel order. approximate: true for a
// straight-line stand-in (no routed path stored), drawn dashed.
// GeoJSON coordinates are [longitude, latitude] (x before y), the reverse of
// the {lat, lng} objects the rest of the app uses.
export default function RouteLine({ points, id = 'route', approximate = false }) {
    const data = useMemo(() => ({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: points.map((p) => [p.lng, p.lat]) },
    }), [points]);

    if (points.length < 2) return null;

    return (
        <Source id={`${id}-source`} type='geojson' data={data}>
            <Layer
                id={`${id}-casing`}
                type='line'
                layout={{ 'line-join': 'round', 'line-cap': 'round' }}
                paint={{ 'line-color': MAP_COLORS.routeCasing, 'line-width': 8, 'line-opacity': 0.9 }}
            />
            <Layer
                id={`${id}-line`}
                type='line'
                layout={{ 'line-join': 'round', 'line-cap': 'round' }}
                paint={{
                    'line-color': MAP_COLORS.route,
                    'line-width': 4.5,
                    ...(approximate ? { 'line-dasharray': [1.5, 1.5] } : {}),
                }}
            />
        </Source>
    );
}
