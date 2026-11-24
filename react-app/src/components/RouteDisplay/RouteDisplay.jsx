import React, { useEffect, useMemo, useState } from 'react';
import BaseMap from '../Map/BaseMap';
import RouteLine from '../Map/RouteLine';
import FitBounds from '../Map/FitBounds';
import MapPin from '../Map/MapPin';
import { useParams } from 'react-router';
import { useSelector, useDispatch } from 'react-redux';
import { getCurrentRoute } from '../../store/routes';
import { Link } from 'react-router';
import Avatar from '../ui/Avatar';
import StatStrip from '../ui/StatStrip';
import RouteSketch from '../RouteSketch/RouteSketch';
import usePageTitle from '../../hooks/usePageTitle';
import Comments from '../Comments/Comments';
import MapAdjustment from '../MapAdjustment/MapAdjustment';
import { useUnits } from '../../context/Units';
import { activityLabel, formatDate, formatDuration } from '../../utils/format';
import { decodePolyline } from '../../utils/polyline';
import { boundsOf } from '../../utils/geo';
import '../ui/Detail.css';


function RouteDisplay() {
    const { routeId } = useParams();
    const route = useSelector(state => state.routes.currentRoute)
    const currUser = useSelector(state => state.session.user)
    const [status, setStatus] = useState('loading')
    const dispatch = useDispatch()
    const { distance } = useUnits();
    usePageTitle(route && String(route.id) === String(routeId) ? route.title : 'Route');

    // Load this one route (it used to reload every route again after every
    // Directions answer, which could loop). Editing the route puts the updated
    // route into the store, so nothing else needs to refetch.
    useEffect(() => {
        let cancelled = false
        setStatus('loading')
        ;(async () => {
            try {
                await dispatch(getCurrentRoute(routeId))
                if (!cancelled) setStatus('done')
            } catch {
                if (!cancelled) setStatus('error')
            }
        })()
        return () => { cancelled = true }
    }, [dispatch, routeId])

    // The path comes from the server (A28): decode it once per route.
    const path = useMemo(() => decodePolyline(route?.polyline, route?.polylinePrecision), [route?.polyline, route?.polylinePrecision])

    // What to draw: the stored path, or (no path stored yet) straight lines
    // through start, waypoints and finish, drawn dashed.
    const routed = path.length >= 2
    const linePoints = useMemo(() => {
        if (routed || !route?.startingPoint) return path
        return [route.startingPoint, ...(route.waypoints || []), route.endingPoint]
    }, [routed, path, route?.startingPoint, route?.endingPoint, route?.waypoints])

    // The map opens already framed around the route.
    const initialView = useMemo(() => (
        linePoints.length ? { bounds: boundsOf(linePoints), fitBoundsOptions: { padding: 48 } } : undefined
    ), [linePoints])

    const current = route && String(route.id) === String(routeId) && route.ownerInfo ? route : null

    if (!current) {
        if (status === 'loading') {
            return <div className='page detail'><div className='skeleton detail__skeleton' role='status'><span className='sr-only'>Loading route</span></div></div>
        }
        return (
            <div className='page page--narrow'>
                <div className='empty-state'>
                    <h1>Route not found</h1>
                    <p>It may have been deleted, or the link is wrong.</p>
                    <Link to='/routes' className='btn btn--primary btn--sm'>Back to routes</Link>
                </div>
            </div>
        )
    }

    const dist = distance(current.distanceM).split(' ')
    const owner = current.ownerInfo

    return (
        <div className='page detail'>
            <header className='detail__head'>
                <div>
                    <p className='detail__owner'>
                        <Link to={`/users/${current.userId}`}><Avatar user={owner} size='sm' /> {owner.firstName} {owner.lastName}</Link>
                        <span className='chip'>{activityLabel(current.travelMode)}</span>
                        <time dateTime={current.createdAt}>{formatDate(current.createdAt)}</time>
                    </p>
                    <h1 className='detail__title'>{current.title}</h1>
                </div>
                {currUser.id === current.userId && <MapAdjustment route={current} />}
            </header>
            <div className='detail__grid'>
                <div className='detail__main'>
                    <div className='media'>
                        <BaseMap
                            key={current.id}
                            initialViewState={initialView}
                            className='detail__map'
                            label={`Map of the route ${current.title}`}
                            fallback={<RouteSketch polyline={current.polyline} precision={current.polylinePrecision} start={current.startingPoint} end={current.endingPoint} waypoints={current.waypoints} title={current.title} />}
                        >
                            <RouteLine points={linePoints} approximate={!routed} />
                            <FitBounds points={linePoints} />
                            <MapPin position={current.startingPoint} variant='start' label='Start' />
                            <MapPin position={current.endingPoint} variant='end' label='Finish' />
                        </BaseMap>
                    </div>
                    <p className='detail__desc'>{current.description}</p>
                </div>
                <aside className='detail__side card'>
                    <StatStrip items={[
                        { label: 'Distance', value: dist[0], unit: dist.slice(1).join(' ') },
                        { label: 'Estimated time', value: current.durationS ? formatDuration(current.durationS) : '' },
                    ]} />
                    <ul className='detail__legend'>
                        <li><span className='dot dot--start' aria-hidden='true' /> Start</li>
                        <li><span className='dot dot--end' aria-hidden='true' /> Finish</li>
                    </ul>
                </aside>
            </div>
            <section className='detail__comments' id='comments' aria-labelledby='comments-h'>
                <Comments id={current.id} />
            </section>
        </div>
    )
}

export default RouteDisplay
