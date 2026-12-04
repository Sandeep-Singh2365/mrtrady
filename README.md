# Mr Trady

Job management for Australian trade businesses (quotes, scheduling, dispatch, invoicing, payments, field app).

| Part | Tech | Folder |
|---|---|---|
| Web app (office + marketing + customer pages) | Next.js 16, React 19, Tailwind 4, shadcn/ui, own query cache (`@/lib/query`) | `apps/web` |
| API (auth, data gateway, files, server functions, webhooks, scheduler) | NestJS 11 + PostgREST | `apps/api` |
| Database (multi-tenant, row-level security) | PostgreSQL 17 on Neon | `db/` |

## Start (Windows PowerShell)

```powershell
npm ci
Copy-Item .env.example .env
npm run db:up        # Docker: Postgres + PostgREST
npm run db:migrate
npm run dev          # http://localhost:3000
npm run smoke        # end-to-end check (second window)
```

- Deploying to staging/live: [docs/DEPLOY.md](docs/DEPLOY.md)
- How this was ported from Lovable and what's left: [docs/PORTING.md](docs/PORTING.md)
- Rules for contributors and AI agents: [AGENTS.md](AGENTS.md) · task prompts: [docs/PROMPTS.md](docs/PROMPTS.md)

| Command (repo root) | Does |
|---|---|
| `npm run dev` | API (:4000, auto-reload) + web (:3000) |
| `npm run typecheck` / `npm test` / `npm run build` | Checks used by CI |
| `npm run db:migrate` / `npm run db:status` | Apply / list migrations (`DATABASE_URL_DIRECT` or `DATABASE_URL`) |
| `npm run gen` | After changing server functions: registries, web stubs and types |
| `npm run smoke -- <url>` | End-to-end test against any environment |
