# Ready-made task prompts (Claude Code / Codex)

Paste one into Claude Code or Codex from the repo root (`D:\Development\startups\mrtrady\app`). Each ends with the checks
from CLAUDE.md: `npm run typecheck`, `npm test`, `npm run build` (and `npm run smoke` with the local stack up).

## Add an operation (read or write)
```
Add <what> to the <module> module. Put the query method in apps/api/src/modules/<module>/<module>.repository.ts
(it runs as the signed-in user; row-level security decides access). If it needs a secret, another service or
admin rights, add a procedure({ access, input }, handler) in <module>.procedures.ts instead, with a zod input
validator. Run npm run gen, then call it from the screen through @/lib/repos/<module> or @/lib/procedures/<module>
inside useQuery / an event handler, and invalidate the affected query keys (lib/queryKeys.ts) after writes.
Dates for "today"/"this week" must use userNow()/userTime() on the server.
```

## Add a database change
```
Add migration db/migrations/<NNNN>_<name>.sql (never edit an applied one). Every business table needs org_id and the
RESTRICTIVE "Tenant isolation" policy (see AGENTS.md). Apply locally with npm run db:migrate. Regenerate
packages/domain/src/database.types.ts from the local database:
npx supabase gen types typescript --db-url "postgresql://postgres:postgres@127.0.0.1:5432/mrtrady" --schema public > packages/domain/src/database.types.ts
(the generator CLI is only used for types; the app does not use Supabase).
```

## Before/after check for a refactor
```
Run the characterization capture before and after the change on identical data:
sh scripts/refactor/reset-run-db.sh && npm run build && sh scripts/refactor/run-local.sh
CAPTURE_IDS="$(sh scripts/refactor/capture-ids.sh)" python3 -I scripts/refactor/capture.py http://localhost:3000 /tmp/capture-before
(apply the change, rebuild, reset, run again into /tmp/capture-after with /tmp/capture-before/ids.json)
python3 -I scripts/refactor/compare.py /tmp/capture-before /tmp/capture-after
Every difference must be explained (a fix) or removed.
```

## New screen
```
Add apps/web/src/screens/_authenticated/<name>.tsx exporting Route = defineScreen("/_authenticated/<name>")({ head, component }),
then node scripts/new-screen.mjs "_authenticated/<name>" "(app)/<name>". Data through repositories/procedures only.
```
