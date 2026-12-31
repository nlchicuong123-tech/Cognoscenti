# Cognoscenti

Cognoscenti turns lecture material into study cards, practice quizzes, and spaced reviews. The active app uses JavaScript, Vite, Express, Supabase, and Gemini. `apps/_archive/` contains the frozen prototype.

## Local setup

Use Node.js 22 and run these commands from the repository root.

```powershell
npm ci
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

If the local `.env` files already exist, keep them and edit their values. Set up Supabase using `supabase/schema.sql`. Fill in the environment files using your project values. Keep the service role key, Gemini keys, and admin secret on the backend. The frontend needs only the Supabase URL, publishable key, and worker URL.

Start each service in its own terminal.

```powershell
npm run dev:backend
```

```powershell
npm run dev:frontend
```

Open `http://localhost:5173`. Guest Demo works without Supabase. Cloud sync, access codes, and slide generation require configured services.

## Checks

```powershell
npm run check
node backend/src/test-schema.js
npm run build --workspace=frontend
```

The live Gemini smoke test is `node backend/src/test-pipeline.js`. It makes real API calls and may consume quota. It does not write to Supabase.

## Publish a pilot

1. Push the repository to GitHub. GitHub Actions runs checks and builds on pushes and pull requests.
2. Create a Supabase project and apply the schema in SQL Editor. Use a staging project first if you already have production data. Configure the Auth Site URL and allowed redirect URLs for your frontend domain.
3. Deploy the backend using `render.yaml` as a Render Blueprint, or create a Node web service with repository root, build command `npm ci`, start command `npm run start --workspace=backend`, and health path `/api/health`.
4. Set backend environment variables from `backend/.env.example` in Render. Set `FRONTEND_ORIGIN` to the exact HTTPS frontend origin. Choose Gemini model IDs available to your account.
5. Deploy the frontend on Cloudflare Pages or Vercel. Use repository root, build command `npm run build --workspace=frontend`, and output directory `frontend/dist`. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_AI_WORKER_URL` to the backend HTTPS URL before building.
6. Check `/api/health`, sign in with a pilot code, upload a small deck, complete a quiz, and confirm progress persists after signing in again.

## Planning for 100 students

Free hosting can serve a small pilot, subject to provider quotas and cold starts. It does not guarantee 100 simultaneous AI generations. The worker currently processes one job at a time in memory. A restart can interrupt jobs and multiple instances do not share the queue. Measure queue wait times, Gemini quotas, database usage, and storage before a class launch. For sustained usage, move jobs to a durable queue and use a separate worker.

Keep uploaded slides private. Back up the database and storage objects separately. Rotate any credentials that were previously shared. Review provider limits before increasing usage.

## Layout

```text
frontend/   Vite app and study features
backend/    Express API, access codes, and slide generation
shared/     Course schemas
supabase/   Database schema and policies
scripts/    Repository checks
apps/       Legacy prototypes
```
