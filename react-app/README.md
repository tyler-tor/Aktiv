# Aktiv frontend (React + Vite)

Requires Node 20.19+ or 22.12+. See the [main README](../README.md) for the whole app.

```bash
cp .env.example .env.local   # put your Mapbox public token (pk.…) in VITE_MAPBOX_TOKEN
npm install
npm run dev      # http://localhost:3000, /api is forwarded to Flask on :8000
npm run build    # production build into react-app/dist (uploaded to S3, served by CloudFront)
npm run preview  # serve the production build locally
npm run lint     # ESLint, including accessibility rules (jsx-a11y)
```

Start the Flask backend first (`flask run` from the repo root) so `/api` calls work. Set `VITE_BACKEND_URL` in `.env.local` if it runs somewhere other than http://localhost:8000. Only variables that start with `VITE_` reach the browser code (`import.meta.env.VITE_...`), so never put a secret in one.
