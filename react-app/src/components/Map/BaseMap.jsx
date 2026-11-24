import React, { useCallback, useState } from 'react';
import Map, { NavigationControl } from 'react-map-gl/mapbox';
import 'mapbox-gl/dist/mapbox-gl.css';
import { MAPBOX_TOKEN, MAP_STYLE } from '../../config';
import './BaseMap.css';

// The one map component every page uses (Mapbox GL JS through react-map-gl).
//
// - Outdoors style, zoom buttons, and Mapbox's attribution + logo (required
//   by Mapbox's terms, so never hide them).
// - mapbox-gl itself (the big WebGL library) is not in the main bundle:
//   react-map-gl downloads it with a dynamic import() the first time a map
//   is shown, and the map pages are lazy-loaded too (App.jsx).
// - reuseMaps keeps one map instance alive between pages: Mapbox bills web
//   maps per "map load", and reusing the instance avoids a new load on every
//   page change.
// - Without VITE_MAPBOX_TOKEN, or if Mapbox rejects the token, it shows a
//   placeholder panel (and the optional `fallback`, e.g. a route sketch)
//   instead of a blank box.
//
// props: initialViewState ({longitude, latitude, zoom} or {bounds}),
// className (sets the size), label (accessible name of the map region),
// fallback (shown instead of the map when it cannot load), mapRef, and any
// react-map-gl <Map> prop (onClick, cursor, interactiveLayerIds, ...).
export default function BaseMap({ initialViewState, className = '', label = 'Map', fallback = null,
    mapRef, children, onError, ...mapProps }) {
    const [failed, setFailed] = useState(false);

    const handleError = useCallback((event) => {
        // Missing tiles or icons also raise "error" events; only a rejected
        // token (401/403) means the map can never work.
        const status = event?.error?.status;
        if (status === 401 || status === 403) setFailed(true);
        if (import.meta.env.DEV) {
            // eslint-disable-next-line no-console
            console.warn('Map error:', event?.error?.message || event);
        }
        onError?.(event);
    }, [onError]);

    if (!MAPBOX_TOKEN || failed) {
        return (
            <div className={`base-map base-map--unavailable ${className}`}>
                {fallback}
                <p className='base-map__notice' role='note'>
                    {!MAPBOX_TOKEN && import.meta.env.DEV
                        ? 'Map unavailable: set VITE_MAPBOX_TOKEN in react-app/.env.local and restart the dev server.'
                        : 'The map could not be loaded right now.'}
                </p>
            </div>
        );
    }

    return (
        <div className={`base-map ${className}`} role='region' aria-label={label}>
            <Map
                ref={mapRef}
                mapboxAccessToken={MAPBOX_TOKEN}
                mapStyle={MAP_STYLE}
                initialViewState={initialViewState}
                reuseMaps
                style={{ width: '100%', height: '100%' }}
                onError={handleError}
                {...mapProps}
            >
                <NavigationControl position='top-right' showCompass={false} />
                {children}
            </Map>
        </div>
    );
}
