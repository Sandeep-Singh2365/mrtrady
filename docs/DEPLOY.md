# Run Mr Trady: dev (your PC) → staging → live

All commands are **Windows PowerShell**, run from the repo folder
`D:\Development\startups\mrtrady\app` unless a step says otherwise.

```
            browser / mobile app
                    │  https://staging.mrtrady.com   (cookies are first-party)
        ┌───────────▼───────────┐
        │  Next.js  (apps/web)  │  Vercel  — pages + /api/* proxy
        └───────────┬───────────┘
                    │  /api/*
        ┌───────────▼───────────┐
        │  NestJS   (apps/api)  │  Fly.io (Sydney) — auth, files, server functions, webhooks, scheduler
        │   └─ PostgREST (127.0.0.1, same container) — data queries with RLS
        └───────────┬───────────┘
                    │
        ┌───────────▼───────────┐       ┌─────────────────────┐
        │  Neon Postgres 17     │       │  Cloudflare R2 (S3) │  photos, PDFs, voice memos
        │  branches: main/staging│      └─────────────────────┘
        └───────────────────────┘
```

| | Dev (your PC) | Staging | Live (private until launch) |
|---|---|---|---|
| Web | `npm run dev` → http://localhost:3000 | Vercel project, branch `staging` | Vercel project, branch `main` (or Hostinger Node.js app) |
| API | `npm run dev` → :4000 | Fly app `mrtrady-api-staging` (`fly.staging.toml`) | Fly app `mrtrady-api` (`fly.live.toml`) |
| DB | Docker Postgres 17 (`npm run db:up`) | Neon branch `staging` | Neon branch `main` |
| Files | `.storage-local/` | R2 bucket `mrtrady-staging` | R2 bucket `mrtrady-live` |
| Scheduler | on | off (lets Neon sleep; turn on to test reminders) | on |

Why not Hostinger for the API: the API runs PostgREST next to NestJS in one Docker container and needs a long-running
scheduler. Hostinger's Business plan runs Node apps but not Docker; a Hostinger **VPS** would work (same Dockerfile).
The web app can run on Hostinger's Node.js hosting if you prefer it to Vercel (section 6).

---

## 0. One-time setup on your PC

```powershell
winget install --id Git.Git -e
winget install --id OpenJS.NodeJS.LTS -e        # Node 24 LTS (includes npm 11 — npm 10 fails on this lockfile)
winget install --id Docker.DockerDesktop -e     # start Docker Desktop once after installing
winget install --id GitHub.cli -e
iwr https://fly.io/install.ps1 -useb | iex      # Fly.io CLI
# reopen PowerShell, then check:
node -v; npm -v; docker --version; gh --version; fly version
```

## 1. Dev on your PC

```powershell
cd D:\Development\startups\mrtrady
git clone https://github.com/Sandeep-Singh2365/mrtrady.git app
cd app
npm ci
Copy-Item .env.example .env
npm run db:up          # Postgres 17 on :5432 + PostgREST on :3001 (Docker)
npm run db:migrate     # builds the full schema (53 migrations) + sets the PostgREST password
npm run dev            # API on :4000 and web on http://localhost:3000
```

In a second PowerShell window: `npm run smoke` → should end with **All checks passed**.

- Sign up at http://localhost:3000/auth (emails are auto-confirmed in dev; links are printed in the API console).
- **Demo data:** on the sign-in page use "Try the demo" — it builds a full demo business (jobs, invoices, staff).
- **Make yourself platform owner** (Platform admin screens):
  `docker compose exec db psql -U postgres -d mrtrady -c "insert into platform_admins(user_id) select id from auth.users where email='you@example.com';"`
- Files you upload in dev are in `.storage-local\` (git-ignored).
- After adding or changing a repository or procedure in `apps/api/src/modules/**`: `npm run gen` (registry, web contracts and stubs).
- New migration: add `db/migrations/0053_<name>.sql`, run `npm run db:migrate`. Never edit an applied migration.

## 2. Neon (database for staging + live)

1. https://console.neon.tech → **New project** `mrtrady`, Postgres **17**, region **AWS Asia Pacific (Sydney)**.
2. **Branches → New branch** `staging` (from `main`). `main` = live.
3. For each branch: **Connect** → copy both strings:
   - pooled (host contains `-pooler`) → `DATABASE_URL`
   - direct (toggle "Connection pooling" off) → `DATABASE_URL_DIRECT`
4. Do **not** enable Neon's "Data API" or install `pg_cron` — we provide both ourselves (`db/compat`).
5. Build the staging schema from your PC (optional — the API also migrates on every deploy):
   ```powershell
   $env:DATABASE_URL_DIRECT = "postgresql://...staging direct url..."
   $env:AUTHENTICATOR_PASSWORD = "<generate: 32+ random chars>"
   npm run db:migrate
   Remove-Item Env:DATABASE_URL_DIRECT
   ```

## 3. Cloudflare R2 (files)

Cloudflare dashboard → R2 → create buckets `mrtrady-staging` and `mrtrady-live` (location hint: Oceania) →
**Manage R2 API tokens** → token with Object Read & Write on those buckets. Note: endpoint
`https://<account-id>.r2.cloudflarestorage.com`, access key id, secret.

## 4. Staging API on Fly.io (Sydney)

```powershell
fly auth login
fly apps create mrtrady-api-staging
fly secrets set -c fly.staging.toml `
  DATABASE_URL="<neon staging pooled>" DATABASE_URL_DIRECT="<neon staging direct>" `
  AUTHENTICATOR_PASSWORD="<same as step 2>" JWT_SECRET="<32+ random chars>" CRON_SECRET="<random>" `
  PUBLIC_APP_URL="https://staging.mrtrady.com" CORS_ORIGINS="https://staging.mrtrady.com" `
  S3_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com" S3_BUCKET="mrtrady-staging" `
  S3_ACCESS_KEY_ID="<r2 key>" S3_SECRET_ACCESS_KEY="<r2 secret>"
fly deploy -c fly.staging.toml          # builds Dockerfile.api, runs migrations, starts API + PostgREST
curl https://mrtrady-api-staging.fly.dev/api/health   # {"status":"ok",...}
```

Generate random secrets in PowerShell: `-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 40 | % {[char]$_})`

Until the staging domain exists, use the Vercel URL for `PUBLIC_APP_URL`/`CORS_ORIGINS` and update later with
`fly secrets set -c fly.staging.toml PUBLIC_APP_URL=...` (restarts the app).

## 5. Staging web on Vercel

1. https://vercel.com/new → import `Sandeep-Singh2365/mrtrady`.
2. **Root Directory:** `apps/web` (framework: Next.js; `vercel.json` sets install/build and region `syd1`).
3. Environment variables: `API_ORIGIN = https://mrtrady-api-staging.fly.dev`, `PUBLIC_APP_URL = https://staging.mrtrady.com`
   (+ `NEXT_PUBLIC_PAYMENTS_CLIENT_TOKEN` when Paddle is set up).
4. Deploy. Then **Settings → Git → Production Branch = `staging`**.
5. **Settings → Domains** → add `staging.mrtrady.com`; at your DNS (Hostinger → DNS zone) add the CNAME Vercel shows.
6. From your PC: `npm run smoke -- https://staging.mrtrady.com` → **All checks passed**.

Every push to `staging` now redeploys the web (Vercel). Redeploy the API with `fly deploy -c fly.staging.toml`
(or add the Fly GitHub Action from docs/PROMPTS.md P-CI).

## 6. Live (private for now)

Same as 4–5 with: Neon branch `main`, `fly.live.toml` (app `mrtrady-api`, always on, scheduler on,
`AUTH_AUTOCONFIRM=false` so emails must be confirmed — set `RESEND_API_KEY` first), R2 bucket `mrtrady-live`,
a second Vercel project with Production Branch `main` and domain `app.mrtrady.com`.
Keep it private: Platform admin → turn the demo off; don't share the URL; add `noindex` until launch.

Web on Hostinger instead of Vercel (Business plan → Websites → Add → Node.js app → GitHub repo):
build command `npm ci && npm run build -w apps/web`, start command `npm run start -w apps/web`, Node 24,
env `API_ORIGIN=https://mrtrady-api.fly.dev`, `PUBLIC_APP_URL=https://app.mrtrady.com`.

## 7. Optional: copy the Lovable data

The Lovable export only contains test users and demo data, so staging/live start clean (use "Try the demo").
If you ever need it: the tables are identical, so `pg_restore --data-only` of the `public` schema (and `auth.users`)
from `backups\mrtrady_261201.backup` into a fresh branch works with the `postgres:17` Docker image.
