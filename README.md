# Aktiv

Plan walking and cycling routes on a map, log your workouts, and follow what your friends are up to. A Strava-style app.

**Live:** [aktiv.tylertorrero.dev](https://aktiv.tylertorrero.dev). Click **Try the demo account** to look around without signing up.

![The Aktiv home map: route pins across North America, grouped where they're close together](docs/screenshots/map.jpg)

I first built Aktiv in 2022 as a project at App Academy. Since then I've rebuilt most of it: a new design with light and dark themes, Mapbox maps instead of Google Maps, routes that follow real roads and trails, workouts and an activity feed, a test suite, and a production deployment on AWS.

Built by Tyler Torrero: [GitHub](https://github.com/tyler-tor) · [LinkedIn](https://www.linkedin.com/in/derek-torrero-02823018a/)

## What you can do

- **Plan a route.** Click the map to drop a start, a finish and any stops in between, and drag a pin to move it. The path follows real roads and trails (Mapbox Directions), and Aktiv works out the distance and expected time.
- **Explore everyone's routes** on the home map. Nearby pins group together; click one to fly to its route. Every route card shows a small map of the path.
- **Log workouts** (walks, runs, hikes and bike rides) with their time and pace.
- **Follow friends.** The activity feed shows your friends' workouts (or everyone's), with suggestions for people you may know.
- **Comment** on routes and workouts, and edit or delete your own comments.
- **Make it yours:** kilometres or miles, a System / Light / Dark theme, and account settings (name, picture, password).

## Screenshots

| | |
|---|---|
| ![Route cards, each with its distance, estimated time and a small map of the path](docs/screenshots/routes.jpg) | ![A route page: the path drawn on a Mapbox map with its distance and estimated time](docs/screenshots/route.jpg) |
| **Routes**: every route shared on Aktiv, newest first | **A route**: the path, distance, time and comments |
| ![The activity feed in the dark theme, with a workout card and the friends list](docs/screenshots/activity-dark.jpg) | ![The login page: "Plan the route. Log the effort. Cheer each other on."](docs/screenshots/login.jpg) |
| **Activity** in the dark theme | **Log in**, or try the demo account |

## Built with

- **Frontend:** React 19, Redux Toolkit, React Router 7, Vite. Maps use Mapbox GL JS (react-map-gl), with supercluster for grouping pins.
- **Backend:** Python 3.12, Flask 3, SQLAlchemy 2, Alembic migrations, Flask-Login, and Flask-WTF for CSRF protection. Route paths come from the Mapbox Directions API, called from the server so its token never reaches the browser, with a rate limit.
- **Database:** PostgreSQL in production, SQLite for local development.
- **Images:** uploads are resized with Pillow and stored in S3.
- **Quality:** 72 pytest tests and ESLint (with jsx-a11y for accessibility).

## How it runs in production

Everything runs on my own AWS account, set up by hand as a learning project:

- **Frontend:** CloudFront serves the React build from a private S3 bucket.
- **API:** CloudFront sends `/api/*` to a Docker Compose stack on EC2, with Caddy in front of gunicorn.
- **Database and uploads:** the database is on RDS PostgreSQL. Uploaded pictures live in a private S3 bucket that CloudFront serves at `/media`.
- **DNS and HTTPS:** DNS is on Cloudflare, and the certificates come from AWS Certificate Manager.

The demo account is shared by every visitor. `flask demo reset` puts its routes, workouts, comments and friends back to the seed data and leaves everyone else alone.

## Run it locally

You need Python 3.12, Node 20.19+ (or 22.12+) and a free [Mapbox](https://www.mapbox.com/) access token.

```bash
# Backend (from the repo root)
python3.12 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env               # every setting is explained in the file
flask db upgrade
flask seed all                     # only seeds an empty database
flask run                          # http://localhost:8000

# Frontend (second terminal)
cd react-app
cp .env.example .env.local         # put your Mapbox token in VITE_MAPBOX_TOKEN
npm install
npm run dev                        # http://localhost:3000
```

Vite forwards `/api` requests to Flask on port 8000. Set `MAPBOX_SERVER_TOKEN` in `.env` too if you want route paths that follow roads; without it, routes are drawn as straight lines between the pins.

**With Docker instead:** `docker compose up --build` runs the API on port 8000 with SQLite, and `docker compose up --build api-pg` does the same with PostgreSQL 17. Then start the frontend as above. The comments at the top of `docker-compose.yml` explain the options.

**Checks:** `pytest` (backend) and `npm run lint` (in `react-app`).
