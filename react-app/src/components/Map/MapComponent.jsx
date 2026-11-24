import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Popup } from "react-map-gl/mapbox";
import { useSelector, useDispatch } from 'react-redux'
import BaseMap from "./BaseMap";
import MapPin from "./MapPin";
import { getAllRoutes } from "../../store/routes";
import { useUnits } from "../../context/Units";
import './MapComponent.css'

// The home map: one pin per route at its start; a pin opens a popup with the
// route's title (link), distance and description.
// lat/lng: where the map starts (HomePage passes the middle of the US).
const MapComponent = ({ lat, lng }) => {
    const dispatch = useDispatch()
    const { distance } = useUnits();
    const routes = useSelector(state => state.routes.routes)
    const [selected, setSelected] = useState(null)
    const initialView = useMemo(() => ({ latitude: lat, longitude: lng, zoom: 3.2 }), [lat, lng])
    const list = useMemo(() => Object.values(routes || {}), [routes])

    useEffect(() => {
        dispatch(getAllRoutes())
    }, [dispatch])

    if (!routes) {
        return <div className="map-loading skeleton" role="status">Loading map...</div>
    }

    return (
        <div id='map' className='map-wrap'>
            <BaseMap initialViewState={initialView} className='map-container' label='Map of all routes'>
                {list.map(route => route.startingPoint && (
                    <MapPin key={route.id} position={route.startingPoint}
                        label={`${route.title} (show details)`}
                        onClick={() => setSelected(route)} />
                ))}
                {selected && (
                    <Popup
                        longitude={selected.startingPoint.lng}
                        latitude={selected.startingPoint.lat}
                        anchor='bottom'
                        offset={16}
                        closeOnClick={false}
                        className='route-popup'
                        maxWidth='16rem'
                        onClose={() => setSelected(null)}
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
