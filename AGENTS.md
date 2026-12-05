# Mr Trady — rules for AI agents (Codex reads this file; Claude Code reads it via CLAUDE.md)

## Platform
- Monorepo, npm workspaces: `apps/web` (Next.js 16 App Router), `apps/api` (NestJS 11), `packages/domain` (shared TypeScript),
  `db/` (SQL migrations), `scripts/`.
- Database: PostgreSQL on Neon (local: Docker Postgres 17). `db/compat/*.sql` provide the roles, `auth.uid()`, `storage.objects`,
  `cron.schedule()`, two-step factors and rate-limit tables. `db/migrations/*.sql` are the source of truth (`npm run db:migrate`).
- Data path: browser `jobsRepo.forSchedule(from, to)` (typed stub, `apps/web/src/lib/repos/*`) -> `POST /api/rpc/jobs.forSchedule`
  -> NestJS `RpcController` -> `apps/api/src/modules/jobs/jobs.repository.ts` -> `db` (the caller's identity, postgrest-js) ->
  internal PostgREST (127.0.0.1, not reachable from outside) -> Postgres as role `authenticated` with the caller's JWT claims.
  Row-level security is the security boundary. There is no generic data route: every read/write is a named operation.
- Operations live in `apps/api/src/modules/<name>/`:
  - `<name>.repository.ts`: objects of query methods (`fooRepo = { ... }`), positional arguments, run as the caller.
  - `<name>.procedures.ts`: `procedure({ access: "user" | "public", input: validator }, handler)` for work needing secrets,
    other services or elevated rights (admin client `adminDb`, outside services in `apps/api/src/integrations/`).
  - Repositories are signed-in only unless listed in `PUBLIC_REPOSITORIES` (`apps/api/src/rpc/rpc.controller.ts`).
  - After adding or changing one: `npm run gen` (registry, typed contracts in `apps/web/src/lib/api/contracts`, browser stubs in
    `apps/web/src/lib/procedures`). CI checks they are up to date (`npm run check:contracts`).
- Wire format (`packages/domain/src/wire.ts`): JSON plus Date, Set, Map, undefined and errors. The browser sends its timezone
  (`x-mt-tz`); server code doing calendar maths uses `userNow()` / `userTime(d)` (`data-access/request-db.ts`), never server time.
- Auth: NestJS `/api/auth/*`, bcrypt passwords in `auth.users`, httpOnly cookies `mt_at` (15 min JWT) + `mt_rt` (rotating refresh),
  two-step codes (TOTP), rate limits in Postgres. Mobile sends `Authorization: Bearer`. Every non-GET needs `x-mt-client` (CSRF) unless Bearer.
- Files: NestJS `/api/storage/*` (browser: `files` from `@/lib/api/files`); access decided by `storage.objects` policies; bytes on
  local disk (dev), Vercel Blob or S3/R2.
- Webhooks (Stripe, Paddle, Twilio, OAuth, scheduler): `apps/api/src/webhooks/<name>.ts` with `defineWebhook(path, handlers)`.
- AI: server code calls `ai.transcribe()` / `ai.extract()` from `apps/api/src/ai/ai.service.ts`, never a vendor SDK. Each
  capability picks its provider from `AI_<CAP>_*` env vars (OpenAI-compatible: pay-per-use or self-hosted); every call
  is rate-limited per user and logged to `ai_usage`. Model answers are checked against zod schemas
  (`packages/domain/src/aiDrafts.ts`) and only ever become drafts a person reviews. Work that runs well on the phone
  (dictation, OCR, summaries) stays on the device (`apps/web/src/lib/ai.ts`). Check with `node scripts/ai-e2e.mjs`.
- Scheduler: `apps/api/src/scheduler/scheduler.ts` runs `cron.job` SQL + the dispatcher; on Vercel via the daily cron and tick-on-request.
- Browser data cache: `@/lib/query` (`useQuery`, `useQueryClient`, `invalidateQueries`) — the app's own, see `lib/query/client.ts`.
- Screens: `apps/web/src/screens/**` export `Route = defineScreen(path)({ component, head })`, navigation via `@/lib/navigation`
  (`Link`, `useNavigate`, `Route.useParams`, `Route.useSearch`). New screen page wrapper: `node scripts/new-screen.mjs`.

## Workflow
- Branches: `feature/*` -> PR -> `staging` (auto-deploys staging) -> PR -> `main` (live). Never force-push `main`/`staging`.
- Before finishing any task run from the repo root: `npm run typecheck`, `npm test`, `npm run build`, and with the local stack up `npm run smoke`.
- Never commit `.env*` (except examples), database dumps, storage exports or secrets.
- Never weaken RLS, tenant isolation or the CSRF check to make something work.
- Record every behaviour/limit/platform choice in `docs/DECISIONS.md` (what, where, how to change); keep `docs/SECURITY.md` current.

## Architecture rules
- App pages: `apps/web/src/screens/_authenticated/` rendered by `apps/web/app/(app)/**/page.tsx`; data through repositories/procedures + `@/lib/query`; RLS is the security boundary.
- Multi-tenant: every business table has `org_id` (default `current_org_id()`, filled from parent rows by `aa_set_org_id` trigger) + one RESTRICTIVE "Tenant isolation" policy (`org_id = current_org_id()`, `org_writable` on writes); new tables need it too.
- Active business = `profiles.active_org_id`, validated in `current_org_id()`; change via `switch_organization` RPC only.
- Roles per business in `organization_members.role` (owner/admin/office/staff); `has_role`/`is_office` read the active business; `user_roles` deprecated. Office tables: one "Office full access" policy via `is_office`; staff via `is_assigned`/own-row. Subcontractors = staff with `profiles.subcontractor`.
- Platform owners (`platform_admins`) act only through SECURITY DEFINER `platform_*` RPCs; support access = logged `support` membership.
- Businesses are created/joined only via `create_organization`/`accept_invitation`/`join_organization` RPCs (enforce seats); sign-up just makes a profile.
- Admin-client code (token pages in `modules/public`/`modules/hub` procedures, webhooks, cron SQL) takes `org_id` from the token/parent row; `business_settings` is one row per org.
- Money/rules single-sourced with tests: `money.ts` (totals, quote options, discount), `accounting.ts` (balances), `saas.ts` (plans, seats, trial/grace, roles, MRR — mirrors DB `org_writable`/`seat_limit`), `tax.ts` (BAS, TPAR, Xero CSV, BPAY), `phase5.ts` (award pay, ABA, claims, price files, safety).
- DB triggers own side effects: per-org doc numbers (`set_doc_no`), stock, notifications (null `user_id` = office-wide), auto badges, `audit_row` audit log. Cron SQL functions queue reminders into `message_log`.
- Email/SMS/Stripe in `apps/api/src/app/lib/integrations.server.ts` (fetch/WebCrypto, `not_configured` without env); webhooks under `/api/public/*` (`apps/api/src/app/routes/api/public/**`) verify signatures first.
- Job check-in needs a same-day `safety_checks` row. Files in private `job-files` bucket via signed URLs.
- Offline: PWA registered only from `src/lib/pwa.ts`; field writes via `saveOrQueue` (`src/lib/offline.ts`).
- Offline writes retain stable record IDs and explicit user/business scope; replay only in the matching authenticated business, and keep rejected operations until retried or discarded.
- Large list screens use `usePagedQuery` and exact server counts with deterministic ordering; `fetchAll` is reserved for operations requiring complete datasets, not list rendering.
- Maps: Leaflet behind ClientOnly + lazy import; Nominatim/OSRM in `src/lib/geo.ts` (no keys).
- Tags are `text[]`; `tags` table holds names/colours only. Branding lives on `business_settings`.
- Marketing pages: top-level screens (prerendered by Next.js) using `MarketingLayout`/`meta()` from `src/components/Marketing.tsx`.
- SaaS billing: Paddle checkout passes `customData.orgId`; `/api/public/payments/webhook` maps prices via `paddleToSub` (saas.ts) onto the org's `subscriptions` row. Never mix with per-business customer payments.
- Storage: new `job-files` paths start with `org_id/` (`orgPath`); `storage_path_allowed()` also accepts legacy job/client folders of the active org.
- Native apps: planned Expo (React Native) field app against the same API; until then the PWA.
- Multi-record actions (accept quote, invoice job/quote, convert request, record payment, replace lines) are single SQL RPCs called via `workflows` (`apps/api/src/modules/workflows`) — never chains of client inserts (atomicity).
- Status changes follow `src/lib/stateMachines.ts`, mirrored by `status_transition_ok()` triggers; paid/void invoice lines, accepted quote lines and overpayments are blocked by triggers; paid-in-full is set by the payments trigger.
- Permissions: `usePerms().can()` in UI mirrors DB `has_permission()`/`require_permission()` used inside RPCs; keep defaults in `permissions.ts` and the SQL in sync.
- Queues: cron SQL takes `pg_try_advisory_xact_lock` + `FOR UPDATE SKIP LOCKED`; reminders carry unique `message_log.dedupe_key`; senders claim rows via `claim_outbox()`.
- Cache keys and targeted invalidation live in `src/lib/queryKeys.ts` (`invalidateFor`); avoid blanket `invalidateQueries()` except after sign-in/sync.
- Generated `types.ts` is the only schema definition for app code; schema changes are new files in `db/migrations/` (never edit an applied one).
- Offline updates carry `baseUpdatedAt`; newer server `updated_at` = conflict kept in outbox (keep mine/theirs). Field reads use `cachedRead` (IndexedDB, user+business scoped).
- Outside providers (message channels, card terminals, accounting) are adapters in registries (`providers.server.ts`, `terminal.server.ts`, `accounting-sync.server.ts`); no provider switch statements.
- Whole-business totals (quality, timesheet week totals, SMS threads, dashboard) come from SQL functions, not client aggregation.
- Client/job choices use `ClientPicker`/`JobPicker` (server search via `src/lib/repos/clients.ts`/`jobs.ts`); never load whole client or job lists (test-enforced) — keeps big businesses fast on phones.
- Every cache key root comes from `keys`/`qk` in `queryKeys.ts`; no string-literal query keys (test-enforced) — so refreshes can't miss screens.
- Status changes outside the atomic RPCs go through `moveStatus()` (`repos/statusGuard.ts`): checks `stateMachines.ts` and compare-and-sets on the old status — blocks double taps and stale screens.
- Document differences (title, totals, payment slip, lines table) live in the `DOCUMENTS` strategy registry (`src/lib/documents.ts`); custom field types in `FIELD_TYPES` (`src/lib/fieldTypes.tsx`); no type switches in shared components.
- Data access lives in the API modules; browser code calls them through `src/lib/repos/*` and `src/lib/procedures/*` only, never `@/lib/api/http|rpc` from screens (architecture.test.ts enforces); screen state/data hooks go in `src/components/containers/`.

- Offline background sync: `public/sync-sw.js` (imported by `public/sw.js`) only wakes open pages to replay — replay needs the signed-in business scope.
- Navigation: office sidebar = `PRIMARY_NAV` (`src/lib/nav.ts`); all other pages appear as tiles on `/manage` from `NAV_ITEMS`/`NAV_HINTS`, icons in `src/components/navIcons.ts` — keeps the menu short while every page stays reachable.
- Printed quotes/invoices render through `DocEditor` with rules in `src/lib/docLayout.ts` (brand merge, GST per line, payment slip; tested) and context from `useDocumentContext`; print isolation is the `.print-doc` CSS in `styles.css`.
- Job next step comes from `src/lib/jobLifecycle.ts` (pure, tested); completion always goes through FieldBar's "create invoice now?" prompt.

- Job services = `job_materials` rows (single source; `invoice_job` copies them); job-level $/% discount and deposit live on `jobs` and carry onto the invoice inside `invoice_job`. Pricing maths only via `discountFrom`/`pricingSummary` in `money.ts` (tested).
- Phone layouts: dense tables use `stack-table` (styles.css) with labels filled by `useStackLabels`, or explicit `md:hidden` cards — never squeeze desktop columns on phones.
- Customer sends (email/SMS/share) go through `SendButton`/`SendDialog` + `sendDocument` server fn with wording from `sendTemplates.ts` (tested); without provider keys it falls back to the device's mail/SMS app — one path, always logged.
- Reports read the `report_summary(from,to)` SQL function only (complete for big businesses, no client paging caps).
- Phone schedules use the shared `DayAgenda`; list date chips/sorting use `quickRanges.ts` + `SortHeader` with server-side filters.
- Long create forms keep typing with `useDraft` (localStorage, user+business scoped); dialogs provide `InDialogContext` so pickers render in-flow.
- Quote conversations live in `quote_messages`; revisions snapshot into `quote_revisions` via `revise_quote`.
- Address autofill = `AddressInput` → `modules/places` procedure (Google Places API with GOOGLE_MAPS_API_KEY, signed-in only).
- Member app mode: `organization_members.work_mode`, null = role default (`resolveWorkMode`).
- Diary: `log_job_changes` + `job_diary()` own events; no duplicate `logActivity`.
- Tap to Pay: `stripe_tap` adapter + `tapToPay.ts`; browser = QR link.
