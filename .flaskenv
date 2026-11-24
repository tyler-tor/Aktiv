# Non-secret settings for the `flask` command (loaded by python-dotenv).
# This file IS committed. Secrets belong in .env (git-ignored), which wins over it.
# `app` is the package; Flask finds its create_app() factory automatically.
FLASK_APP=app
# Debugger + auto-reload for `flask run` (replaces FLASK_ENV=development,
# removed in Flask 2.3). The app environment itself is APP_ENV in .env.
FLASK_DEBUG=1
# Port for `flask run` (Flask's default 5000 is taken by AirPlay on macOS).
# Same as gunicorn's local default, docker compose and the Vite proxy target.
FLASK_RUN_PORT=8000
