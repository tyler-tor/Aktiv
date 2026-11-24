import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Where Flask listens during development. Default: port 8000 (FLASK_RUN_PORT
  // in .flaskenv, gunicorn's local default and docker compose). Override it in
  // react-app/.env.local or the shell, e.g. VITE_BACKEND_URL=http://127.0.0.1:9000.
  // It is only read here, by the dev server; nothing is added to the browser bundle.
  const env = loadEnv(mode, process.cwd(), '');
  const backend = env.VITE_BACKEND_URL || 'http://localhost:8000';

  return {
    plugins: [react()],
    server: {
      // Same port as the old Create React App dev server; the Mapbox public
      // token's URL restriction allows http://localhost:3000/*.
      port: 3000,
      // In development the browser talks only to Vite (localhost:3000); Vite
      // forwards every /api request to Flask, so cookies stay same-origin and
      // no CORS is needed.
      proxy: {
        '/api': backend,
      },
    },
    build: {
      // `npm run build` writes react-app/dist/. In production these files go
      // to S3 + CloudFront; locally Flask can serve them (SERVE_FRONTEND).
      outDir: 'dist',
      // mapbox-gl is one ~1.9 MB file (about 530 KB gzipped). It is only
      // downloaded by pages that show a map (react-map-gl imports it
      // dynamically), so the size warning for it is expected.
      chunkSizeWarningLimit: 2000,
    },
  };
});
