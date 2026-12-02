// Client stubs. The implementation runs in the API: apps/api/src/app/lib/billing.functions.ts
// (served at /api/fn/billing.<name>). Regenerate with: node scripts/port-web.mjs
import { serverFn } from "@/compat/server-fn";
import type * as impl from "./fn-types/billing.functions";

export const resolvePaddlePrice = serverFn<typeof impl.resolvePaddlePrice>("billing.resolvePaddlePrice", "GET");
export const billingPortal = serverFn<typeof impl.billingPortal>("billing.billingPortal", "POST");
