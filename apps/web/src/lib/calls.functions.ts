// Client stubs. The implementation runs in the API: apps/api/src/app/lib/calls.functions.ts
// (served at /api/fn/calls.<name>). Regenerate with: node scripts/port-web.mjs
import { serverFn } from "@/compat/server-fn";
import type * as impl from "./fn-types/calls.functions";

export const startCall = serverFn<typeof impl.startCall>("calls.startCall", "POST");
