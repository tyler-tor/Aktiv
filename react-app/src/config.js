// Frontend configuration that is baked into the bundle at build time.
//
// Mapbox *public* access token (starts with "pk."). Create it in your Mapbox
// account with URL restrictions (your site + http://localhost:3000/*) and put
// it in react-app/.env.local (never committed):
//   VITE_MAPBOX_TOKEN=pk.your-token
// Vite only exposes variables starting with VITE_, and reads them when you
// run `npm run dev` / `npm run build`; restart after changing it.
// A browser token is public by nature (anyone can see it in the page), which
// is why the URL restrictions matter. The *secret* server token (sk.) used
// for directions lives only in the backend's environment.
export const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || '';

if (!MAPBOX_TOKEN && import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.warn('VITE_MAPBOX_TOKEN is not set: maps will show a placeholder. See react-app/.env.example');
}

// Mapbox Outdoors: terrain shading, contour lines, trails and paths, which
// suits running and cycling routes.
export const MAP_STYLE = 'mapbox://styles/mapbox/outdoors-v12';
