# Decisions log

Every choice that shapes how Mr Trady behaves or is built: what was decided, where it lives, how to change it, and
what else was considered. Nothing here is final; each entry says what it takes to change. Newest entries at the end.
Status: **Active** (in force), **Proposed** (waiting on Sandeep), **Superseded** (kept for history).

| # | Decision | Status |
|---|---|---|
| D-01 | Platform: NestJS API + Next.js web + Neon Postgres, hosted on Vercel | Active |
| D-02 | Data in Australia (Sydney) | Active |
| D-03 | Every data call is a named API operation; row-level security is the security boundary | Active |
| D-04 | PostgREST stays inside the API for now (typed SQL later, only when triggered) | Active |
| D-05 | Own browser data cache instead of TanStack Query | Active |
| D-06 | Own sign-in (no third-party auth service) | Active |
| D-07 | Rate limits stored in Postgres (no Redis) | Active |
| D-08 | No job queue / Redis / Kafka until a trigger appears | Active |
| D-09 | Switchable AI layer, per capability, drafts only | Active |
| D-10 | File storage: Vercel Blob now, Cloudflare R2 later if triggered | Active |
| D-11 | Email via Resend from mrtrady.com; sign-up auto-confirmed until DNS is verified | Active (temporary part) |
| D-12 | Scheduled jobs: daily Vercel cron + tick-on-request (Hobby plan) | Active (temporary) |
| D-13 | Staging behind Vercel login; live public on its own domain at launch | Active / launch step |
| D-14 | Security headers, file-serving policy, dependency checks | Active |
| D-15 | Test data (Lovable backup) on staging and live | Active (temporary) |
| D-16 | Observability: Vercel logs now; error tracking + OpenTelemetry before launch | Proposed |
| D-17 | Mobile and desktop apps: Expo for iOS/Android, installable web app for desktop | Proposed |
| D-18 | Vercel Pro before taking paying customers | Proposed (required) |
| D-19 | DNS: Cloudflare DNS (registrar can stay anywhere) | Proposed |
| D-20 | Release flow: feature branch -> staging -> main | Active |

---

### D-01 Platform
NestJS 11 API (`apps/api`) and Next.js 16 web (`apps/web`) in one repo, shared code in `packages/domain`, Postgres on Neon,
both apps deployed together on Vercel (the API as a container from `Dockerfile.api`).
- Change: the API is a plain Docker image, so it can move to Fly.io, Hostinger VPS, AWS, etc. without code changes.
- Considered: Fly.io (needs its own account/token), staying on Supabase (rejected: the goal was to own the stack).

### D-02 Data in Australia
Neon project `mrtrady` in `aws-ap-southeast-2` (Sydney); Vercel functions in `syd1`. Fits Australian Privacy Principles
(APP 8 cross-border disclosure is simpler when data stays onshore) and keeps latency low for AU/NZ users.
- Change: new Neon project in another region + data copy; Vercel region in `vercel.json`/project settings.

### D-03 Named operations + row-level security
Browser -> `POST /api/rpc/<module>.<operation>` -> NestJS -> database as the signed-in user. Every table has the
RESTRICTIVE "Tenant isolation" policy. No generic data route. Rules: `AGENTS.md`, enforced by `architecture.test.ts`.
- Change: not intended to change; it is the security model.

### D-04 PostgREST inside the API
The API reaches Postgres through PostgREST (open-source, MIT; not a Supabase service) on 127.0.0.1, using the open-source
`@supabase/postgrest-js` client library. No Supabase account, service or data is involved.
- Why keep it: it works, it is tested, and it let 356 queries move unchanged.
- Trigger to replace with typed SQL (Kysely): a query PostgREST can't express well, a need for multi-statement
  transactions in TypeScript, measurable latency from the extra local hop, or wanting one process per container.
  Done module by module, each verified against the old output.

### D-05 Own query cache
`apps/web/src/lib/query` replaces TanStack Query with the same behaviour (retries 3, refetch on focus/reconnect,
5-minute cache). 16 tests. Change: swap back is possible; the API is the same shape.

### D-06 Own sign-in
NestJS `/api/auth/*`: bcrypt passwords, httpOnly cookies, two-step codes (authenticator app), Google sign-in.
| Setting | Value | Where | Change by |
|---|---|---|---|
| Minimum password length | 8 | `MIN_PASSWORD`, `apps/api/src/auth/auth.service.ts` | code edit + deploy |
| Access token lifetime | 15 min | `ACCESS_TOKEN_TTL` (seconds) env var | Vercel env var + redeploy |
| Refresh token lifetime | 30 days (rotating, one use) | `REFRESH_TOKEN_TTL_DAYS` env var | Vercel env var + redeploy |
| Email confirmation | off until Resend DNS verified | `AUTH_AUTOCONFIRM` env var | set `false` after D-11 |
- Planned: breached-password check (Have I Been Pwned range API, k-anonymity) and NIST 800-63B wording (see SECURITY.md).

### D-07 Rate limits (Postgres, no Redis)
Fixed windows in table `auth.rate_limit_hit`, shared by every API instance. Values in `RULES`,
`apps/api/src/common/rate-limit.ts` (change = one-line edit + deploy):
| Rule | Limit |
|---|---|
| Sign-in per IP / per email | 30 / 10 per 15 min |
| Sign-up per IP | 10 per hour |
| Password reset per email / per IP | 3 / 10 per hour |
| Email/code verification per IP | 30 per 15 min |
| Token refresh per IP | 300 per 15 min |
| Two-step code attempts per user | 10 per 15 min |
| Password change per user | 10 per hour |
| Signed-out page calls (quotes, booking, portal) per IP | 240 per minute |
| Demo sessions per IP | 10 per hour |
| Server AI calls per user | 60 per hour |
- Later: per-plan AI limits and spend caps per business (`ai_usage` already records every call).
- Trigger for Redis: rate-limit writes showing up as database load.

### D-08 No job queue, Redis, Kafka or RabbitMQ yet
Everything currently finishes inside a request; scheduled work uses the scheduler + advisory locks.
- Next step when triggered: a Postgres job table (`FOR UPDATE SKIP LOCKED`) — no new infrastructure.
- Triggers: email sending needs retries, AI work takes longer than a request, or bulk jobs (mass SMS, exports).
- Redis/BullMQ only if Postgres becomes the bottleneck; Kafka rejected (event streaming at a scale we don't have).

### D-09 AI layer
`apps/api/src/ai/`. Capabilities `transcribe` and `extract`, each configured by `AI_<CAP>_BASE_URL / _API_KEY / _MODEL /
_PROVIDER / _TIMEOUT_MS` (any OpenAI-compatible service, pay-per-use or self-hosted). Off until configured.
- Model answers are schema-checked; photo->quote and email->job only produce drafts; prices come from the catalog.
- Phone-side features (dictation, OCR, summaries) stay on the device.
- Change provider: env vars only. Add a provider type: one file in `apps/api/src/ai/providers/`.

### D-10 File storage: Vercel Blob
`FILE_STORAGE_DRIVER=vercel-blob` (drivers: `local`, `s3`, `vercel-blob`).
| | Vercel Blob (chosen) | Cloudflare R2 (alternative) |
|---|---|---|
| Setup | none, same account and bill | Cloudflare account + API keys |
| Downloads | charged per GB | free egress |
| Storage price | higher | lower |
| Code | ready | ready (`s3` driver) |
- Switch to R2 when: storage passes ~50 GB, or download bandwidth becomes a real cost. Change = env vars + copy files.

### D-11 Email (Resend)
Domain `mrtrady.com` created in Resend (Tokyo region), key in Vercel as `RESEND_API_KEY`, `EMAIL_FROM` set.
Waiting on 4 DNS records (see todo). After verification: `AUTH_AUTOCONFIRM=false`.

### D-12 Scheduled jobs
Hobby plan allows one daily cron: `vercel.json` runs `/api/public/cron/tick` at 20:05 UTC, plus a tick on incoming
requests (`TICK_ON_REQUEST`). Pro allows per-minute schedules (move to Vercel Schedules then).

### D-13 Vercel login in front of the sites
Vercel Deployment Protection asks for a Vercel login on `*.vercel.app` URLs. That is for us, not customers.
- Staging: stays protected (industry standard: pre-production is private).
- Live: at launch it gets the custom domain (e.g. `app.mrtrady.com`); with "Standard Protection" the production custom
  domain is public and only our own sign-in applies. Customers never see Vercel.
- Automated tests reach staging with the bypass secret (`VERCEL_AUTOMATION_BYPASS_SECRET`); revoke when CI takes over.

### D-14 Security baseline (2026-12-05)
- Web: `X-Frame-Options: SAMEORIGIN`, CSP `frame-ancestors 'self'; base-uri 'self'; object-src 'none'`, nosniff,
  Referrer-Policy, Permissions-Policy (`apps/web/next.config.ts`). Allow `/book/*` framing only if a booking widget ships.
- API: no `X-Powered-By`, nosniff, `Cache-Control: no-store` on sign-in and data (`apps/api/src/main.ts`).
- Stored files: SVGs served with a no-script sandbox policy (`setFileType`, `storage.controller.ts`).
- Dependencies: Dependabot weekly; CI fails on high-severity advisories (`npm audit --omit=dev`).
  `overrides.zod` in root `package.json` patches a nested old zod in `@vercel/blob`; remove once Blob ships a fix.

### D-15 Test data
Lovable backup (47 users, 32 businesses, 4,425 jobs) loaded into staging and live for testing.
- Before launch: wipe live (or reset the `main` branch from a clean schema) and keep or replace staging data.

### D-16 Observability (proposed)
Now: Vercel runtime logs (1 hour retention on Hobby). Before launch: error tracking (Sentry) and OpenTelemetry traces/logs
exported to Grafana Cloud (free tier). Rejected for now: self-run Kibana/ELK, Prometheus servers, Kubernetes.

### D-17 Mobile and desktop apps (proposed)
- iOS + Android: Expo (React Native), sharing `packages/domain` and the API contracts; offline queue + sync.
- Windows: the web app as an installable app (PWA packaged for Microsoft Store); macOS/Linux: installable web app.
  Native desktop shell (Tauri) only if a desktop-only feature needs it.
- Store accounts: Apple USD 99/year, Google Play USD 25 once (new personal accounts need a 14-day closed test with
  12 testers), Microsoft Store free.

### D-18 Vercel Pro (required before charging customers)
Vercel's Hobby plan is for personal, non-commercial use only. Also brings per-minute schedules and longer logs.

### D-19 DNS (proposed)
Domain registration and DNS hosting are separate. Recommended: DNS on Cloudflare (free, fast, DNSSEC, good API), app on a
subdomain CNAME'd to Vercel, existing cPanel site and email records kept. Alternatives: Vercel DNS (simplest if everything
web is on Vercel), Hostinger DNS (if the domain moves there). Fly.io does not host DNS.

### D-20 Release flow
`feature/*` -> `staging` (auto-deploys, smoke/auth tests) -> `main` (live), each with typecheck/tests/build green.
Migrations run on container start under an advisory lock (safe with several instances).
