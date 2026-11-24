import { useEffect, useState } from 'react';
import { csrfFetch } from '../store/csrf';
import { straightLineM } from '../utils/geo';

// Live route preview while planning: asks the backend (POST
// /api/directions/preview), which asks Mapbox with the server token, so the
// browser never holds a Directions-capable token.
//
// Waits until the points have stopped changing for DEBOUNCE_MS (dragging a
// pin fires many changes) and cancels an answer that is no longer needed.
// Returns { status: 'idle' | 'loading' | 'done' | 'error', routed, polyline,
// precision, distanceM, durationS, reason, error }. When the server cannot
// route (no token, no route, rate limited, offline) the distance is the
// straight-line estimate, so a route can still be saved.
const DEBOUNCE_MS = 400;
const IDLE = { status: 'idle', routed: false };

export default function useRoutePreview(points, mode, enabled = true) {
    const [result, setResult] = useState(IDLE);
    const key = enabled && mode && points.length >= 2
        ? `${mode}|${points.map((p) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`).join(';')}`
        : null;

    useEffect(() => {
        if (!key) {
            setResult(IDLE);
            return undefined;
        }
        const controller = new AbortController();
        const estimate = straightLineM(points);
        setResult((prev) => ({ ...prev, status: 'loading' }));
        const timer = setTimeout(async () => {
            try {
                const res = await csrfFetch('/api/directions/preview', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ mode, points }),
                    signal: controller.signal,
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    const message = res.status === 429
                        ? 'Too many previews in a short time; showing a straight-line estimate.'
                        : (data.errors && data.errors[0]) || 'Could not preview the route.';
                    setResult({ status: 'error', routed: false, distanceM: estimate, durationS: null, error: message });
                    return;
                }
                setResult({ status: 'done', ...data });
            } catch (error) {
                if (error.name === 'AbortError') return;
                setResult({ status: 'error', routed: false, distanceM: estimate, durationS: null,
                    error: 'Could not reach the server; showing a straight-line estimate.' });
            }
        }, DEBOUNCE_MS);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
        // `key` stands for mode + the points' values
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);

    return result;
}
