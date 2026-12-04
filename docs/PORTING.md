# Port from Lovable (TanStack Start + Supabase) to Next.js + NestJS + Neon

Goal: translate, don't rewrite. Business logic, SQL, screens, components and tests were moved **unchanged**;
only the platform underneath was replaced through small compatibility layers.

## What moved where

| Lovable | Now | Changed? |
|---|---|---|
| `drizzle/migrations/*.sql` (51 files) | `db/migrations/0000…0050` | **Byte-identical** |
| Hotfixes applied directly to the live DB (4 functions, 1 trigger, all GRANT/REVOKEs) | `db/migrations/0051_sync_live_db_2026_12_01.sql` | New — extracted from the database export so the schema equals production |
| pg_cron "if available" daily job | `db/migrations/0052_schedule_daily_recurring_jobs.sql` | New |
| Supabase platform (roles, `auth.uid()`, `auth.users`, `storage.objects`, pg_cron) | `db/compat/0000_platform_compat.sql` | New, ~150 lines |
| Supabase PostgREST + Auth + Storage | `apps/api` (NestJS) + embedded PostgREST | New |
| `src/lib/*.functions.ts` (42 server functions) | `apps/api/src/app/lib/` | Unchanged except 3 provider calls (below) |
| `src/lib/*.server.ts`, `src/routes/api/**` (webhooks, cron, OAuth) | `apps/api/src/app/…` | Unchanged except Paddle/Places |
| `src/routes/**` (74 screens) | `apps/web/src/screens/**` + generated `apps/web/app/**/page.tsx` | Only import lines changed |
| `src/components`, `src/lib`, `src/hooks`, `styles.css`, `public/` | `apps/web/src/...` | Unchanged |
| `@tanstack/react-router` | `apps/web/src/compat/router.tsx` (same API on `next/navigation`) | New |
| `@tanstack/react-start` (createServerFn/useServerFn) | API: `apps/api/src/compat/react-start.ts`; web: generated typed stubs | New |
| `@/integrations/supabase/client` | Same import path, new implementation (`/api/data`, `/api/auth`, `/api/storage`) | Rewritten (one file) |
| vite-plugin-pwa service worker | `apps/web/public/sw.js` (same caching rules) | New |
| Tests (247) | 246 pass unchanged; 1 TanStack route-tree test removed (no longer applies) | — |

Verified (in the build environment): schema rebuilt from scratch matches the live export (100 tables, 281 RLS policies,
all functions/triggers); `scripts/smoke.mjs` (auth, cross-business RLS isolation, RPCs, embedded selects, counts, storage
rules, signed URLs, CSRF, server-function auth) passes directly and through the Next.js proxy; demo business seeding runs
unchanged; scheduler runs all 7 SQL jobs; 16 main screens load with data in a real browser; `next build` prerenders 65 pages.

## Changed behaviour (intentional)

- Google sign-in: own OAuth flow in the API (`/api/auth/oauth/google`) instead of Lovable's broker. Needs `GOOGLE_CLIENT_ID/SECRET`
  (Google Cloud → Credentials → OAuth client, redirect URI `https://<app>/api/auth/oauth/google/callback`).
- Address lookup calls Google Places directly (`GOOGLE_MAPS_API_KEY`), Paddle is called directly (`PADDLE_*_API_KEY`;
  plan keys → price ids via `PADDLE_PRICES_*` JSON or `custom_data.external_id` on the Paddle price).
- Voice-memo transcription uses any OpenAI-compatible speech-to-text endpoint (`AI_BASE_URL`), including a self-hosted
  open-source Whisper server.
- CSRF: every non-GET API call must send `x-mt-client` (the web client does) or a Bearer token (mobile).

## Remaining checklist (in priority order) — prompts in docs/PROMPTS.md

1. **Two-step sign-in (TOTP MFA)** — the screens exist; the API part is stubbed (reports "no factors"). Prompt P1.
2. **Set-password screen** for password recovery links (the old app had none; recovery currently signs in and sends to Security). Prompt P2.
3. **Email sending for auth** uses Resend when `RESEND_API_KEY` is set (`apps/api/src/common/email.ts`); otherwise logs links.
4. **SEO titles** for screens whose `head()` builds the title dynamically (blog/industries) — static ones are already in generated `layout.tsx`. Prompt P3.
5. **Rate limiting** on `/api/auth/*`, `/api/public/*` and token pages. Prompt P4.
6. **Deploy pipeline**: GitHub Action to `fly deploy` on push to `staging`/`main`. Prompt P-CI.
7. **Mobile app** (Expo + offline sync) talks to the same API with Bearer tokens (`X-Client: mobile` returns tokens in the body).
8. Remove the compat layers gradually (optional, later): screens can switch from `@/compat/router` to `next/navigation`, and hot data paths can move from PostgREST queries to typed NestJS endpoints — one module at a time, tests first.

## Rules for future changes

- Database: new migration file, `npm run db:migrate`, then regenerate `packages/domain/src/database.types.ts` (see docs/PROMPTS.md).
- Server function: edit in `apps/api/src/app/lib`, then `npm run gen`.
- New screen: `apps/web/src/screens/<path>.tsx` with `createFileRoute("/<path>")({ component })`, then `node scripts/port-web.mjs`.

## Phase 2 (Dec 2026): native data layer
The compatibility layers above are gone:
- Browser database queries (356 methods) moved to NestJS modules (`apps/api/src/modules/*/*.repository.ts`); the browser calls
  named operations at `/api/rpc/<namespace>.<method>`. The generic `/api/data` route is closed.
- Server functions (42) became `procedure(...)` definitions in `*.procedures.ts`; webhooks became `defineWebhook(...)` files.
- TanStack Query replaced by the app's own cache (`apps/web/src/lib/query`); the router layer renamed to `@/lib/navigation`.
- Shared code moved to `packages/domain`. Verified with before/after captures of 88 screens (scripts/refactor).
