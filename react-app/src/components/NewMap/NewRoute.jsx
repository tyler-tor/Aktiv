import React, { useState, useEffect } from 'react'
import { useDispatch } from 'react-redux'
import { useNavigate } from 'react-router';
import { addRoute } from '../../store/routes'
import ImageUploadComponent from '../ImageUploadComponenet';
import RouteEditor, { PreviewSummary, usePath } from '../Map/RouteEditor';
import useRoutePreview from '../../hooks/useRoutePreview';
import { pointsPayload, straightLineM } from '../../utils/geo';
import { useUnits } from '../../context/Units'
import { formatDuration } from '../../utils/format'
import { useToast } from '../../context/Toast'
import usePageTitle from '../../hooks/usePageTitle'
import '../ui/Forms.css'

const INITIAL_VIEW = { latitude: 37.090240, longitude: -95.712891, zoom: 3.2 };

function NewRoute() {
  const dispatch = useDispatch()
  const navigate = useNavigate();
  const [points, setPoints] = useState([])
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false)
  const toast = useToast()
  const { distance: fmtDistance } = useUnits()
  usePageTitle('Plan a route')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [url, setUrl] = useState('');
  const [travelingMode, setTravelingMode] = useState('')
  // Live path, distance and time from the server (Mapbox), once there are two points and a mode
  const preview = useRoutePreview(points, travelingMode)
  const path = usePath(preview.routed ? preview.polyline : null, preview.precision)

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (points.length < 2) {
      setErrors(['Place a start and a finish on the map'])
      return
    }
    if (!url) {
      setErrors(['You need to upload a image for your route'])
      return
    }
    const payload = {
      title,
      description,
      ...pointsPayload(points),
      traveling_mode: travelingMode,
      // The server recomputes these from Mapbox when it saves; they are the
      // fallback when directions are not available.
      distance_m: preview.distanceM ?? straightLineM(points),
      duration_s: preview.durationS ?? null,
      image_url: url
    }
    setSaving(true)
    const data = await dispatch(addRoute(payload))
    setSaving(false)
    if (data) {
      setErrors(data)
    } else {
      toast.success('Route saved')
      navigate('/routes')
    }
  }

  useEffect(() => {
    setErrors([])
  }, [points, url])

  return (
    <div className='page new'>
      <header className='new__head'>
        <h1 className='new__title'>Plan a route</h1>
        <p className='page-lead'>Click the map to place a start, a finish and any stops in between. Distance and time are worked out for you.</p>
      </header>
      <div className='new__grid'>
        <section className='new__map-col' aria-label='Route map'>
          <RouteEditor points={points} onChange={setPoints} path={path} initialViewState={INITIAL_VIEW} />
          {points.length >= 2 && !travelingMode && <p className='field-hint'>Choose a travel mode to see the route.</p>}
          <PreviewSummary preview={preview} formatDistance={fmtDistance} formatDuration={formatDuration} />
        </section>
        <form className='form card new__form' onSubmit={handleSubmit}>
          <div className='form-errors' role='alert'>
            {errors.map((error, ind) => (<p key={ind} className='form-error'>{error}</p>))}
          </div>
          <div className='field'>
            <span className='field-label' id='nr-pic-label'>Cover picture</span>
            <ImageUploadComponent setUrl={setUrl} labelledBy='nr-pic-label' />
            {url && <p className='field-hint'>Picture uploaded.</p>}
          </div>
          <div className='field'>
            <label htmlFor='nr-title'>Title</label>
            <input id='nr-title' type='text' required maxLength={30} className='input' value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className='field'>
            <label htmlFor='nr-desc'>Description</label>
            <textarea id='nr-desc' required maxLength={1000} className='textarea' value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className='field'>
            <label htmlFor='nr-mode'>Travel mode</label>
            <select id='nr-mode' required className='select' value={travelingMode} onChange={(e) => setTravelingMode(e.target.value)}>
              <option value='' disabled>Choose how you will travel</option>
              <option value='WALKING'>Walking</option>
              <option value='BICYCLING'>Cycling</option>
            </select>
          </div>
          <button type='submit' className='btn btn--primary btn--block' disabled={saving}>{saving ? 'Saving...' : 'Save route'}</button>
        </form>
      </div>
    </div>
  )
}

export default NewRoute
