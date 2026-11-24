import React, { useState, useEffect, useMemo } from 'react'
import { useDispatch } from 'react-redux'
import { updateRoute } from '../../store/routes';
import RouteEditor, { PreviewSummary, usePath } from '../Map/RouteEditor';
import useRoutePreview from '../../hooks/useRoutePreview';
import { useToast } from '../../context/Toast';
import { useUnits } from '../../context/Units';
import { formatDuration } from '../../utils/format';
import { boundsOf, pointsPayload, routePoints, straightLineM } from '../../utils/geo';

const shapeKey = (points, mode) => `${mode}|${points.map((p) => `${p.lat},${p.lng}`).join(';')}`

function EditMapForm({ route, onClose }) {
    const dispatch = useDispatch()
    const toast = useToast()
    const { distance: fmtDistance } = useUnits()
    const original = useMemo(() => routePoints(route), [route])
    const [points, setPoints] = useState(original)
    const [errors, setErrors] = useState([]);
    const [saving, setSaving] = useState(false);
    const [title, setTitle] = useState(route?.title)
    const [description, setDescription] = useState(route?.description)
    const [travelingMode, setTravelingMode] = useState(route?.travelMode)

    // Only ask for a new preview once the points or the mode differ from the
    // saved route (opening the dialog costs no Directions request).
    const changed = shapeKey(points, travelingMode) !== shapeKey(original, route?.travelMode)
    const preview = useRoutePreview(points, travelingMode, changed)
    const previewPath = usePath(preview.routed ? preview.polyline : null, preview.precision)
    const storedPath = usePath(route?.polyline, route?.polylinePrecision)
    const path = changed ? previewPath : storedPath

    const initialView = useMemo(() => (
        original.length ? { bounds: boundsOf(original), fitBoundsOptions: { padding: 40 } } : undefined
    ), [original])

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (points.length < 2) {
            setErrors(['A route needs a start and a finish'])
            return
        }
        const payload = {
            id: route.id,
            title,
            description,
            ...pointsPayload(points),
            traveling_mode: travelingMode,
            distance_m: changed ? (preview.distanceM ?? straightLineM(points)) : route.distanceM,
            duration_s: changed ? (preview.durationS ?? null) : route.durationS,
            image_url: route.imageUrl
        }
        setSaving(true)
        const res = await dispatch(updateRoute(payload))
        setSaving(false)
        if (res) {
            setErrors(res)
        } else {
            toast.success('Route updated')
            onClose()
        }
    }

    useEffect(() => {
        setErrors([])
    }, [title, description, travelingMode, points])

    if (!route) {
        return null
    }

    return (
        <div className='dialog dialog--wide'>
            <h2 className='dialog__title'>Edit route</h2>
            <p className='dialog__text'>Drag the pins to move them, click the map to extend the route, or remove points in the list.</p>
            <div className='edit-map'>
                <RouteEditor points={points} onChange={setPoints} path={path} initialViewState={initialView}
                    className='edit-map__map' label='Route map' />
                {changed && <PreviewSummary preview={preview} formatDistance={fmtDistance} formatDuration={formatDuration} />}
            </div>
            <form className='form' onSubmit={handleSubmit}>
                <div className='form-errors' role='alert'>
                    {errors.map((error, ind) => (<p key={ind} className='form-error'>{error}</p>))}
                </div>
                <div className='field'>
                    <label htmlFor='em-title'>Title</label>
                    <input id='em-title' type='text' required maxLength={30} className='input' value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <div className='field'>
                    <label htmlFor='em-desc'>Description</label>
                    <textarea id='em-desc' required maxLength={1000} className='textarea' value={description} onChange={(e) => setDescription(e.target.value)} />
                </div>
                <div className='field'>
                    <label htmlFor='em-mode'>Travel mode</label>
                    <select id='em-mode' className='select' value={travelingMode} onChange={(e) => setTravelingMode(e.target.value)}>
                        <option value='WALKING'>Walking</option>
                        <option value='BICYCLING'>Cycling</option>
                        {travelingMode === 'DRIVING' && <option value='DRIVING'>Driving</option>}
                    </select>
                </div>
                <div className='btn-row dialog__actions'>
                    <button type='button' className='btn btn--secondary' onClick={onClose} disabled={saving}>Cancel</button>
                    <button type='submit' className='btn btn--primary' disabled={saving}>{saving ? 'Saving...' : 'Save route'}</button>
                </div>
            </form>
        </div>
    )
}

export default EditMapForm
