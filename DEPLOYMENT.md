# Cognoscenti pilot deployment

## 1. Publish source

Review the commit and confirm you own or have permission to redistribute the
included artwork in `assets/characters/_raw/`. Check repository visibility on
GitHub before pushing. Local environment files are ignored by Git.

```powershell
git status -sb
git log -1 --stat
git remote -v
git push origin main
```

## 2. Configure Supabase

Create or select a Supabase project. Review `supabase/schema.sql` and run it
in the SQL Editor. Back up an existing database before applying schema changes.
In Authentication settings, set Site URL and allowed redirect URLs to the
final frontend HTTPS origin. Copy the project URL and publishable key for
the frontend. Keep the secret/service-role key on the backend only.

## 3. Deploy API on Render

Create a Blueprint from the repository using `render.yaml`. Set the
environment variables in the Render dashboard. Use the exact frontend HTTPS
origin for `FRONTEND_ORIGIN`. Set `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `ADMIN_SECRET_CODE`,
`GEMINI_API_KEYS`, and available Gemini model IDs. Never put secret keys
in frontend variables. Verify `https://YOUR-API/api/health` after deployment.

## 4. Deploy frontend on Vercel

Import the repository with the root directory set to the repository root.
The included `vercel.json` installs dependencies, builds the frontend, and
publishes `frontend/dist`. Set these variables before building

- `VITE_SUPABASE_URL` — project URL
- `VITE_SUPABASE_ANON_KEY` — publishable key
- `VITE_AI_WORKER_URL` — Render API HTTPS URL

Deploy, then update Render's `FRONTEND_ORIGIN` and Supabase Auth URLs with
the final Vercel domain. Redeploy if build-time frontend values change.

## 5. Verify the pilot

Sign in, complete a study part and practice quiz, reload and confirm progress
persists. Upload a small non-sensitive deck, wait for generation, and open its
cards. Check a diagram, formula and chart if present. Free-tier quotas and
cold starts can delay generation. The in-memory worker queue can lose work
on restart; use a durable queue before relying on uninterrupted production jobs.
