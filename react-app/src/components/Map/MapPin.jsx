import React, { useCallback } from 'react';
import { Marker, useMap } from 'react-map-gl/mapbox';
import './MapPin.css';

// A pin on a <BaseMap> (react-map-gl <Marker> with our own HTML inside, so it
// follows the design tokens and is reachable by keyboard and screen readers).
//
// props: position {lat, lng}; label (accessible name, also the tooltip);
// variant 'start' (accent dot) | 'end' (ring) | 'waypoint' (small dot) | 'pin';
// onClick() makes it a button; draggable + onMove({lat, lng}) lets the user
// drag it or nudge it with the arrow keys (Shift = bigger steps).
const NUDGE_PX = 10;
const KEY_STEPS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

export default function MapPin({ position, label, variant = 'pin', onClick, draggable = false, onMove, children }) {
    const { current: map } = useMap();

    const handleKeyDown = useCallback((event) => {
        const step = KEY_STEPS[event.key];
        if (!draggable || !step || !map) return;
        event.preventDefault();
        event.stopPropagation(); // the map would pan otherwise
        const size = event.shiftKey ? NUDGE_PX * 5 : NUDGE_PX;
        const point = map.project([position.lng, position.lat]);
        const next = map.unproject([point.x + step[0] * size, point.y + step[1] * size]);
        onMove?.({ lat: next.lat, lng: next.lng });
    }, [draggable, map, position.lat, position.lng, onMove]);

    if (typeof position?.lat !== 'number' || typeof position?.lng !== 'number') return null;

    const interactive = !!onClick || draggable;
    const hint = draggable ? ' (drag or use arrow keys to move)' : '';
    const className = `map-pin map-pin--${variant}${interactive ? ' map-pin--interactive' : ''}`;

    return (
        <Marker
            longitude={position.lng}
            latitude={position.lat}
            anchor='center'
            draggable={draggable}
            onDragEnd={(event) => onMove?.({ lat: event.lngLat.lat, lng: event.lngLat.lng })}
            onClick={(event) => {
                // keep the click from also reaching the map (which may add a point)
                event.originalEvent?.stopPropagation();
                onClick?.();
            }}
        >
            {interactive
                ? <button type='button' className={className} aria-label={`${label}${hint}`} title={label}
                    onKeyDown={handleKeyDown}>{children}</button>
                : <span className={className} role='img' aria-label={label} title={label}>{children}</span>}
        </Marker>
    );
}
