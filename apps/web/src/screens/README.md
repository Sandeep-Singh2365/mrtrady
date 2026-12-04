# Screens

Each file here is one screen: it exports `Route = defineScreen("/path")({ component, head })` from `@/lib/navigation`.
The Next.js page that shows it is a small wrapper in `apps/web/app/**/page.tsx` (create one with `node scripts/new-screen.mjs`).

- `_authenticated/*` are signed-in screens (the sign-in gate is `apps/web/app/(app)/layout.tsx`).
- File names map to paths: `jobs.$id.tsx` is `/jobs/$id` (`Route.useParams().id`); `jobs_.$id.report.tsx` is `/jobs/$id/report`.
- Data comes from `@/lib/repos/*` and `@/lib/procedures/*` (operations on the API) inside `useQuery` from `@/lib/query`.
  Screens never call `@/lib/api/http` or `@/lib/api/rpc` directly (enforced by `src/lib/architecture.test.ts`).
