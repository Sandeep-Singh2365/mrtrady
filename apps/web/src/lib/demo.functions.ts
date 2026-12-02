// Client stubs. The implementation runs in the API: apps/api/src/app/lib/demo.functions.ts
// (served at /api/fn/demo.<name>). Regenerate with: node scripts/port-web.mjs
import { serverFn } from "@/compat/server-fn";
import type * as impl from "./fn-types/demo.functions";

export const resetDemoData = serverFn<typeof impl.resetDemoData>("demo.resetDemoData", "POST");
export const startDemoSession = serverFn<typeof impl.startDemoSession>("demo.startDemoSession", "POST");
