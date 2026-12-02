# Mr Trady — rules for AI agents (Codex reads this file; Claude Code reads it via CLAUDE.md)

## Platform (Dec 2026 port from Lovable)
- Monorepo, npm workspaces: `apps/web` (Next.js 16 App Router), `apps/api` (NestJS 11), `db/` (SQL migrations), `scripts/`.
- Database: PostgreSQL on Neon (local: Docker Postgres 17). `db/compat/0000_platform_compat.sql` provides the roles, `auth.uid()`,
  `storage.objects` and `cron.schedule()` the business SQL expects. `db/migrations/*.sql` are the source of truth (`npm run db:migrate`).
- Data path: browser `supabase.from/rpc(...)` (postgrest-js) -> Next.js `/api/*` rewrite -> NestJS `/api/data/*` (session check) ->
  PostgREST (embedded, 127.0.0.1) -> Postgres with role `authenticated` + `request.jwt.claims`. RLS is still the security boundary.
- Auth: NestJS `/api/auth/*`, bcrypt passwords in `auth.users`, httpOnly cookies `mt_at` (15 min JWT) + `mt_rt` (rotating refresh).
  Mobile sends `Authorization: Bearer` + `X-Client: mobile`. Every non-GET needs header `x-mt-client` (CSRF) unless Bearer.
- Files: NestJS `/api/storage/*`; access decided by the original `storage.objects` RLS policies; bytes on local disk (dev) or S3/R2.
- Server functions: original `*.functions.ts` live UNCHANGED in `apps/api/src/app/lib/`, run through `apps/api/src/compat/react-start.ts`,
  exposed at `/api/fn/<module>.<export>`. Web stubs in `apps/web/src/lib/*.functions.ts` + types in `src/lib/fn-types/` are GENERATED:
  after changing a server function run `npm run gen`.
- Scheduler: `apps/api/src/scheduler/scheduler.ts` runs `cron.job` SQL on schedule + `/api/public/cron/dispatch` every 2 min (advisory lock).
- Screens keep the TanStack-style API through `apps/web/src/compat/router.tsx` (`Link`, `useNavigate`, `createFileRoute`, `Route.useSearch`).
  New screens: add `src/screens/...tsx` with `createFileRoute(...)` and run `node scripts/port-web.mjs` to generate the `app/**/page.tsx`.

## Workflow
- Branches: `feature/*` -> PR -> `staging` (auto-deploys staging) -> PR -> `main` (live). Never force-push `main`/`staging`.
- Before finishing any task run from the repo root: `npm run typecheck`, `npm test`, `npm run build`, and with the local stack up `npm run smoke`.
- Never commit `.env*` (except examples), database dumps, storage exports or secrets.
- Never weaken RLS, tenant isolation or the CSRF check to make something work.

## Architecture rules (unchanged from the Lovable version; paths updated)
- App pages: `apps/web/src/screens/_authenticated/` rendered by `apps/web/app/(app)/**/page.tsx`, browser data client (`@/integrations/supabase/client`) + TanStack Query; RLS is the security boundary.
- Multi-tenant: every business table has `org_id` (default `current_org_id()`, filled from parent rows by `aa_set_org_id` trigger) + one RESTRICTIVE "Tenant isolation" policy (`org_id = current_org_id()`, `org_writable` on writes); new tables need it too.
- Active business = `profiles.active_org_id`, validated in `current_org_id()`; change via `switch_organization` RPC only.
- Roles per business in `organization_members.role` (owner/admin/office/staff); `has_role`/`is_office` read the active business; `user_roles` deprecated. Office tables: one "Office full access" policy via `is_office`; staff via `is_assigned`/own-row. Subcontractors = staff with `profiles.subcontractor`.
- Platform owners (`platform_admins`) act only through SECURITY DEFINER `platform_*` RPCs; support access = logged `support` membership.
- Businesses are created/joined only via `create_organization`/`accept_invitation`/`join_organization` RPCs (enforce seats); sign-up just makes a profile.
- Admin-client code (token pages in `public.functions.ts`/`hub.functions.ts`, webhooks, cron SQL) takes `org_id` from the token/parent row; `business_settings` is one row per org.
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
- Multi-record actions (accept quote, invoice job/quote, convert request, record payment, replace lines) are single SQL RPCs called via `src/lib/repos/workflows.ts` — never chains of client inserts (atomicity).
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
- Data access lives in `src/lib/repos/*`; components (outside `ui/`, `containers/`) and refactored routes never import the database client (architecture.test.ts enforces); screen state/data hooks go in `src/components/containers/`.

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
- Address autofill = `AddressInput` → `places.functions.ts` (Google Places API with GOOGLE_MAPS_API_KEY, signed-in only).
- Member app mode: `organization_members.work_mode`, null = role default (`resolveWorkMode`).
- Diary: `log_job_changes` + `job_diary()` own events; no duplicate `logActivity`.
- Tap to Pay: `stripe_tap` adapter + `tapToPay.ts`; browser = QR link.
