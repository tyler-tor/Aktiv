import React, { useEffect, useMemo } from "react";
import { useSelector, useDispatch } from 'react-redux'
import BaseMap from "./BaseMap";
import { getAllRoutes } from "../../store/routes";
import './MapComponent.css'

// lat/lng: where the map starts (HomePage passes the middle of the US); the
// user pans and zooms from there.
const MapComponent = ({ lat, lng }) => {
    const dispatch = useDispatch()
    const routes = useSelector(state => state.routes.routes)
    const initialView = useMemo(() => ({ latitude: lat, longitude: lng, zoom: 3.2 }), [lat, lng])

    useEffect(() => {
        dispatch(getAllRoutes())
    }, [dispatch])

    if (!routes) {
        return <div className="map-loading skeleton" role="status">Loading map...</div>
    }

    return (
        <div id='map' className='map-wrap'>
            <BaseMap initialViewState={initialView} className='map-container' label='Map of all routes' />
        </div>
    );
}

export default React.memo(MapComponent)
