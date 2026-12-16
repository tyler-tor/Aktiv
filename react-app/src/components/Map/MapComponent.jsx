import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { Marker, Popup, useMap } from "react-map-gl/mapbox";
import { useSelector, useDispatch } from 'react-redux'
import Supercluster from "supercluster";
import BaseMap from "./BaseMap";
import MapPin from "./MapPin";
import RouteLine from "./RouteLine";
import { getAllRoutes } from "../../store/routes";
import { useUnits } from "../../context/Units";
import { decodePolyline } from "../../utils/polyline";
import { boundsOf, routePoints } from "../../utils/geo";
import './MapComponent.css'

// The home map: one pin per route at its start. Pins that are close together
// at the current zoom are grouped into a numbered circle; clicking the circle
// zooms in until they separate. Clicking a pin flies to that route, draws its
// path and opens a popup with the title (link), distance and description.
// lat/lng: where the map starts (HomePage passes the middle of the US).

// Pins closer than this many pixels are grouped. Past MAX_CLUSTER_ZOOM every
// pin is shown on its own (routes that start at the same spot still split).
const CLUSTER_RADIUS_PX = 48;
const MAX_CLUSTER_ZOOM = 14;

const prefersReducedMotion = () =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Room around a framed route: more on the left on wide screens, where the
// "Explore routes" panel covers the map, and at the bottom on phones.
// The popup (up to 16rem wide, centred on the start) must clear the panel too.
const framePadding = () => {
    if (typeof window === 'undefined') return 60;
    if (window.innerWidth <= 640) return { top: 140, right: 40, bottom: 200, left: 40 };
    return { top: 140, right: 80, bottom: 60, left: Math.min(500, Math.round(window.innerWidth * 0.4)) };
};

// The pins and groups. A child of <BaseMap> so it can use the map instance.
function RoutePins({ routes, onSelect }) {
    const { current: map } = useMap();
    const [view, setView] = useState(null); // { bbox, zoom }

    const index = useMemo(() => {
        const cluster = new Supercluster({ radius: CLUSTER_RADIUS_PX, maxZoom: MAX_CLUSTER_ZOOM });
        cluster.load(routes.filter((route) => route.startingPoint).map((route) => ({
            type: 'Feature',
            properties: { routeId: route.id },
            geometry: { type: 'Point', coordinates: [route.startingPoint.lng, route.startingPoint.lat] },
        })));
        return cluster;
    }, [routes]);

    // Re-group whenever the map stops moving.
    useEffect(() => {
        if (!map) return undefined;
        // The visible area from the canvas corners (plus a margin, so pins at
        // the edge still show). map.getBounds() is not used: after fitBounds
        // with padding it only covers the area inside the padding, which hid
        // the pin of the route that had just been framed.
        const update = () => {
            const canvas = map.getContainer();
            const margin = 60;
            const nw = map.unproject([-margin, -margin]);
            const se = map.unproject([canvas.clientWidth + margin, canvas.clientHeight + margin]);
            const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
            setView({
                bbox: [clamp(nw.lng, -180, 180), clamp(se.lat, -85, 85), clamp(se.lng, -180, 180), clamp(nw.lat, -85, 85)],
                zoom: Math.round(map.getZoom()),
            });
        };
        update();
        map.on('moveend', update);
        return () => map.off('moveend', update);
    }, [map]);

    if (!view) return null;
    const byId = Object.fromEntries(routes.map((route) => [route.id, route]));
    const items = index.getClusters(view.bbox, view.zoom);

    const zoomInto = (feature) => {
        const [lng, lat] = feature.geometry.coordinates;
        const zoom = Math.min(index.getClusterExpansionZoom(feature.properties.cluster_id), MAX_CLUSTER_ZOOM + 1);
        map.easeTo({ center: [lng, lat], zoom, duration: prefersReducedMotion() ? 0 : 600 });
    };

    return items.map((feature) => {
        const [lng, lat] = feature.geometry.coordinates;
        if (feature.properties.cluster) {
            const count = feature.properties.point_count;
            const size = count < 10 ? 'sm' : count < 50 ? 'md' : 'lg';
            return (
                <Marker key={`cluster-${feature.properties.cluster_id}`} longitude={lng} latitude={lat} anchor='center'
                    onClick={(event) => { event.originalEvent?.stopPropagation(); zoomInto(feature); }}>
                    <button type='button' className={`map-cluster map-cluster--${size}`}
                        aria-label={`${count} routes start here. Zoom in to see them`} title={`${count} routes: zoom in`}>
                        {feature.properties.point_count_abbreviated}
                    </button>
                </Marker>
            );
        }
        const route = byId[feature.properties.routeId];
        return (
            <MapPin key={route.id} position={route.startingPoint}
                label={`${route.title} (show on map)`}
                onClick={() => onSelect(route)} />
        );
    });
}

// The selected route: its path, a finish marker, and the map framed around it.
function SelectedRoute({ route, path }) {
    const { current: map } = useMap();
    const points = path.points;
    const key = points.map((p) => `${p.lat},${p.lng}`).join(';');

    useEffect(() => {
        const bounds = boundsOf(points);
        if (map && bounds) {
            map.fitBounds(bounds, { padding: framePadding(), maxZoom: 15, duration: prefersReducedMotion() ? 0 : 1200 });
        }
        // `key` stands for the points' values
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [map, key]);

    return (
        <>
            <RouteLine id='home-selected' points={points} approximate={path.approximate} />
            <MapPin position={route.endingPoint} variant='end' label={`Finish of ${route.title}`} />
        </>
    );
}

const MapComponent = ({ lat, lng }) => {
    const dispatch = useDispatch()
    const { distance } = useUnits();
    const routes = useSelector(state => state.routes.routes)
    const [selected, setSelected] = useState(null)
    const [path, setPath] = useState(null) // { points, approximate } of the selected route
    const initialView = useMemo(() => ({ latitude: lat, longitude: lng, zoom: 3.2 }), [lat, lng])
    const list = useMemo(() => Object.values(routes || {}), [routes])
    const selectedId = useRef(null)

    useEffect(() => {
        dispatch(getAllRoutes())
    }, [dispatch])

    // The home list leaves paths out (it would be large); fetch the one clicked.
    const select = useCallback(async (route) => {
        selectedId.current = route.id;
        setSelected(route);
        const straight = { points: routePoints(route).filter(Boolean), approximate: true };
        setPath(straight);
        try {
            const res = await fetch(`/api/routes/${route.id}`);
            if (!res.ok) return;
            const full = await res.json();
            const decoded = decodePolyline(full.polyline, full.polylinePrecision);
            if (decoded.length >= 2) {
                // Only if the user has not picked another route meanwhile.
                if (selectedId.current === route.id) setPath({ points: decoded, approximate: false });
            }
        } catch {
            // keep the straight-line stand-in
        }
    }, []);

    const clear = useCallback(() => { selectedId.current = null; setSelected(null); setPath(null); }, []);

    if (!routes) {
        return <div className="map-loading skeleton" role="status">Loading map...</div>
    }

    return (
        <div id='map' className='map-wrap'>
            <BaseMap initialViewState={initialView} className='map-container' label='Map of all routes'>
                {selected && path && <SelectedRoute route={selected} path={path} />}
                <RoutePins routes={list} onSelect={select} />
                {selected && (
                    <Popup
                        longitude={selected.startingPoint.lng}
                        latitude={selected.startingPoint.lat}
                        anchor='bottom'
                        offset={16}
                        closeOnClick={false}
                        className='route-popup'
                        maxWidth='16rem'
                        onClose={clear}
                    >
                        <div className="iw-container">
                            <Link to={`/routes/${selected.id}`} className='iw-title'>{selected.title}</Link>
                            <p className="iw-meta">{distance(selected.distanceM)}</p>
                            <p className="iw-description">{selected.description}</p>
                        </div>
                    </Popup>
                )}
            </BaseMap>
        </div>
    );
}

export default React.memo(MapComponent)
