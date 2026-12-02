// Client stubs. The implementation runs in the API: apps/api/src/app/lib/account.functions.ts
// (served at /api/fn/account.<name>). Regenerate with: node scripts/port-web.mjs
import { serverFn } from "@/compat/server-fn";
import type * as impl from "./fn-types/account.functions";

export const deleteMyAccount = serverFn<typeof impl.deleteMyAccount>("account.deleteMyAccount", "POST");
