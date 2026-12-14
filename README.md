# Sugarfree

Sugarfree is a diabetes risk support app for logging vitals, understanding risk signals, and sharing urgent cases with a doctor. It combines rule-based checks with a machine-learning model and keeps the key workflows in one place:

- **Vitals and history:** record readings and review the latest patient data.
- **Risk insights:** combine rule-based and ML scores, with explanations for score changes.
- **Alerts and guidance:** surface critical events and optional AI triage summaries.
- **Care sharing:** prepare urgent cases to share with a doctor.
- **AI assistant:** chat with voice input and report uploads when a Gemini API key is configured.

## Tech Stack

- **Web app:** Next.js, React, and TypeScript
- **API:** FastAPI with SQLAlchemy
- **Risk model:** Python, pandas, and scikit-learn
- **Storage:** SQLite for local development; PostgreSQL for the Render deployment
- **Optional AI:** Gemini for chat and explanations

## Project Map

- `app/` contains the web pages and API proxy routes.
- `components/` and `lib/` contain reusable interface pieces and frontend helpers.
- `backend/` contains the FastAPI app, risk scoring, model training, and database setup.
- `scripts/` contains local development helpers for starting the API and preparing model data.
- `render.yaml` defines the production API and database services.

## Quick Start (Local)

### 1) Prerequisites

- Node.js 20+
- npm
- Python 3.10+ (3.11+ recommended)

### 2) Install frontend deps

```bash
npm install
```

### 3) Configure environment

Copy the template:

```bash
cp .env.local.example .env.local
```

Optional keys:

- `GEMINI_API_KEY` for AI explanations/chat
- `DATABASE_URL` only when you want PostgreSQL locally (otherwise SQLite is used automatically)

### 4) Run everything (web + API)

```bash
npm run dev
```

This single command works on Windows, macOS, and Linux. It:

- frees port `8000` if a previous API process is still holding it
- creates `backend/venv` on first run and installs `backend/requirements.txt` (reinstalled only when that file changes)
- trains the risk model (`backend/model.pkl` + `backend/scaler.pkl`) from `backend/data/diabetes.csv` if it is missing
- starts the Next.js app at `http://localhost:3000`
- starts the FastAPI backend at `http://127.0.0.1:8000`

The first run takes a few minutes while the Python dependencies install.

To run only one side of the app, use `npm run dev:web` for Next.js or `npm run dev:api` for FastAPI. The API health check is available at `http://127.0.0.1:8000/health`.

## Experience Links (Local)

After `npm run dev`, open:

- Home: [http://localhost:3000](http://localhost:3000)
- Log vitals: [http://localhost:3000/enter-data](http://localhost:3000/enter-data)
- Live dashboard: [http://localhost:3000/dashboard](http://localhost:3000/dashboard)
- Alerts & AI: [http://localhost:3000/alerts](http://localhost:3000/alerts)
- Predictor: [http://localhost:3000/predict](http://localhost:3000/predict)

## How Data Flows

1. User submits vitals in `Log vitals`.
2. Frontend posts to backend `/reading`.
3. Backend computes:
   - rule score
   - ML score
   - hybrid score
   - alert type + explanation
4. Dashboard reads latest readings.
5. Alerts page shows critical/early events and AI guidance.

## Important Behavior

- Critical alert band is triggered at risk basis `>= 40`.
- Alerts and dashboard are patient-ID based (`P001`, `P002`, etc.).
- If API is unreachable, the dashboard shows an API connection error and does not substitute generated readings.
- When `model.pkl` and `scaler.pkl` are absent, the risk engine uses its deterministic score stub (not a trained model) and the Predictor's `/predict` endpoint returns an error. `npm run dev`/`npm run dev:api` and the Render build run `backend/train.py` to create them; to retrain by hand, run `train.py` with the backend venv's Python from the `backend` folder.

## Troubleshooting

- If backend is not reachable:
  - ensure `npm run dev` (or `npm run dev:api`) is running
  - check the `api` lines in the terminal for FastAPI startup errors
- If `npm run dev:api` says Python 3 was not found:
  - install Python 3.10+ and make sure `py -3` (Windows) or `python3` (macOS/Linux) works in a terminal
- If Python dependencies get into a bad state:
  - delete `backend/venv` and run `npm run dev:api` again to rebuild it
- If AI text is missing:
  - set `GEMINI_API_KEY` in `.env.local`
- If dashboard/alerts look empty:
  - log at least one vitals entry for the same patient ID

## Scripts

- `npm run dev` - run Next.js + FastAPI together
- `npm run dev:web` - run only frontend
- `npm run dev:api` - run only backend (sets up `backend/venv` if needed)
- `npm run dev:free` - stop whatever is listening on port 8000
- `npm run build` - production build
- `npm run start` - run production frontend
- `npm run lint` - run ESLint

## Persistent production deployment (Vercel + Render)

The Next.js frontend and FastAPI API are separate services. `render.yaml` provisions a Render FastAPI web service and a persistent Render PostgreSQL database. The backend runs `Base.metadata.create_all()` at startup for the existing `readings`, `alerts`, `profiles`, and `simulator_state` tables. `DATABASE_URL` is read only by FastAPI; it is never placed in browser code. Locally, leaving it unset uses `backend/sugarfree.db`.

### Render backend and database

1. Push this repository to your Git host and create a Render Blueprint from the repository, using its root `render.yaml`.
2. The Blueprint creates the `sugarfree-api` service and `sugarfree-postgres` database. Its build step installs the requirements and runs `train.py` so the ML model is available. PostgreSQL is provisioned on the paid `basic-256mb` plan so the database is persistent; review current Render pricing before provisioning.
3. Set the Render service environment variable `CORS_ORIGINS` to the Vercel site origins if browser clients will call FastAPI directly (for example, `https://sugarfree.vercel.app`). The current frontend calls FastAPI through its same-origin Next.js proxy, so CORS is not used for the normal app flow.
4. Optionally set `GEMINI_API_KEY` on Render for Gemini explanations/chat. Without it, the existing explanation fallback is used.
5. Deploy and verify `https://<render-service>.onrender.com/health`; a ready response includes `{"ok":true,"service":"sugarfree-api","database":"ok"}`. A database failure returns HTTP 503.

Required backend host environment:

- `DATABASE_URL`: supplied by the Blueprint from the private Render PostgreSQL connection string. If creating services manually, use the database's **internal** PostgreSQL URL here.
- `CORS_ORIGINS`: optional for the same-origin proxy flow; otherwise comma-separated exact frontend origins.
- `GEMINI_API_KEY`: optional.
- `PORT`: supplied by Render; the start command binds to it.

### Vercel frontend

Import this repository into Vercel and set the project Root Directory to the repository root. In **Settings → Environment Variables**, set:

- `BACKEND_URL` = the FastAPI service base URL, such as `https://sugarfree-api.onrender.com` (no `/health` suffix).

Apply it to Production and Preview as needed, then redeploy; the proxy reads `BACKEND_URL` at request time. Do not set `DATABASE_URL` or any PostgreSQL credential in Vercel. No `NEXT_PUBLIC_*` backend URL is required; browser requests use `/api/backend/*` on the Vercel origin.

### Running frontend and backend in separate terminals

`npm run dev` is the simplest option. To run the two services separately instead, start FastAPI in terminal 1 from the repository root:

```bash
npm run dev:api
```

Start Next.js in terminal 2 from the repository root:

```bash
npm run dev:web
```

Then open `http://localhost:3000`. With no `DATABASE_URL`, SQLite data persists in `backend/sugarfree.db`. Verify the API at `http://127.0.0.1:8000/health` (in PowerShell: `Invoke-RestMethod http://127.0.0.1:8000/health`).

For local PostgreSQL testing, set `DATABASE_URL` in the backend process environment before starting FastAPI. Keep that value in a backend-only environment file or secret store; do not add it to `NEXT_PUBLIC_*` variables or frontend configuration.
