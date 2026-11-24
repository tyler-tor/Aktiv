import React, { useMemo, useRef } from 'react';
import BaseMap from './BaseMap';
import MapPin from './MapPin';
import RouteLine from './RouteLine';
import { decodePolyline } from '../../utils/polyline';
import { MAPBOX_TOKEN } from '../../config';
import './RouteEditor.css';

// Map for planning or editing a route. `points` ([{lat, lng}], start first,
// finish last, waypoints between) is owned by the parent; every change goes
// through onChange(nextPoints).
//
// - Click the map to add a point: the first click is the start, the next the
//   finish, and each further click extends the route (the old finish becomes
//   a waypoint).
// - Drag a pin (or focus it and use the arrow keys) to move it.
// - Keyboard alternative to clicking: "Add point at map centre".
// - The list under the map names every point and can remove any of them.
// `path` is drawn when given (the routed preview or stored path), otherwise
// straight dashed lines between the points.
export const MAX_POINTS = 25;

const pointLabel = (index, count) => {
    if (index === 0) return 'Start';
    if (index === count - 1) return 'Finish';
    return `Waypoint ${index}`;
};

export default function RouteEditor({ points, onChange, path, initialViewState, className = 'new__map', label = 'Route map' }) {
    const mapRef = useRef(null);
    const full = points.length >= MAX_POINTS;
    const routed = Array.isArray(path) && path.length >= 2;
    const linePoints = routed ? path : points;

    const addPoint = (point) => {
        if (!full) onChange([...points, point]);
    };
    const movePoint = (index, point) => onChange(points.map((p, i) => (i === index ? point : p)));
    const removePoint = (index) => onChange(points.filter((_, i) => i !== index));
    const addAtCentre = () => {
        const centre = mapRef.current?.getCenter();
        if (centre) addPoint({ lat: centre.lat, lng: centre.lng });
    };

    const hint = full ? `A route can have at most ${MAX_POINTS} points.`
        : points.length === 0 ? 'Click the map to place the start.'
        : points.length === 1 ? 'Click the map to place the finish.'
        : 'Click the map to extend the route. Drag a pin, or focus it and use the arrow keys, to adjust it.';

    return (
        <div className='route-editor'>
            <div className='btn-row route-editor__tools' role='group' aria-label='Route points'>
                <button type='button' className='btn btn--secondary btn--sm' onClick={addAtCentre}
                    disabled={!MAPBOX_TOKEN || full}>Add point at map centre</button>
                <button type='button' className='btn btn--secondary btn--sm'
                    onClick={() => onChange(points.slice(0, -1))} disabled={!points.length}>Undo last point</button>
                <button type='button' className='btn btn--secondary btn--sm'
                    onClick={() => onChange([])} disabled={!points.length}>Clear</button>
            </div>
            <p className='field-hint' role='status'>{hint}</p>
            <div className='media'>
                <BaseMap
                    mapRef={mapRef}
                    initialViewState={initialViewState}
                    className={className}
                    label={`${label}: click to add a point`}
                    cursor={full ? undefined : 'crosshair'}
                    onClick={(event) => addPoint({ lat: event.lngLat.lat, lng: event.lngLat.lng })}
                >
                    <RouteLine id='editor-route' points={linePoints} approximate={!routed} />
                    {points.map((point, index) => (
                        <MapPin
                            // index keys on purpose: a pin is "the n-th point" and its look depends on its position
                            key={index}
                            position={point}
                            variant={index === 0 ? 'start' : index === points.length - 1 && points.length > 1 ? 'end' : 'waypoint'}
                            label={pointLabel(index, points.length)}
                            draggable
                            onMove={(next) => movePoint(index, next)}
                        />
                    ))}
                </BaseMap>
            </div>
            {points.length > 0 && (
                <ol className='route-editor__points' aria-label='Points on this route'>
                    {points.map((point, index) => (
                        <li key={index}>
                            <span className={`route-editor__dot route-editor__dot--${index === 0 ? 'start' : index === points.length - 1 && points.length > 1 ? 'end' : 'way'}`} aria-hidden='true' />
                            <span className='route-editor__name'>{pointLabel(index, points.length)}</span>
                            <span className='route-editor__coords'>{point.lat.toFixed(4)}, {point.lng.toFixed(4)}</span>
                            <button type='button' className='btn btn--ghost btn--sm' onClick={() => removePoint(index)}
                                aria-label={`Remove ${pointLabel(index, points.length).toLowerCase()}`}>Remove</button>
                        </li>
                    ))}
                </ol>
            )}
        </div>
    );
}

// The stored or previewed path as [{lat, lng}] (empty when there is none).
export const usePath = (polyline, precision) => useMemo(
    () => (polyline ? decodePolyline(polyline, precision) : []), [polyline, precision]);

// "8.2 km, about 1:05" plus a note on where the numbers come from.
export function PreviewSummary({ preview, formatDistance, formatDuration }) {
    if (!preview || preview.status === 'idle') return null;
    if (preview.status === 'loading' && preview.distanceM == null) {
        return <p className='new__result route-preview' role='status'>Working out the route...</p>;
    }
    const note = preview.status === 'loading' ? 'Updating...'
        : preview.routed ? 'Along roads and paths for this travel mode.'
        : preview.error || (preview.reason === 'no_route'
            ? 'No route found along roads or paths; this is a straight-line estimate.'
            : 'Straight-line estimate (route directions are not available).');
    return (
        <p className='new__result route-preview' role='status'>
            <strong>{formatDistance(preview.distanceM)}</strong>
            {preview.durationS ? <> in about <strong>{formatDuration(preview.durationS)}</strong></> : null}
            <span className='route-preview__note'>{note}</span>
        </p>
    );
}
