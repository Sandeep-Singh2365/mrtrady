// Client stubs. The implementation runs in the API: apps/api/src/app/lib/messaging.functions.ts
// (served at /api/fn/messaging.<name>). Regenerate with: node scripts/port-web.mjs
import { serverFn } from "@/compat/server-fn";
import type * as impl from "./fn-types/messaging.functions";

export const getChannelStatus = serverFn<typeof impl.getChannelStatus>("messaging.getChannelStatus", "GET");
export const sendOutbox = serverFn<typeof impl.sendOutbox>("messaging.sendOutbox", "POST");
export const sendOnMyWay = serverFn<typeof impl.sendOnMyWay>("messaging.sendOnMyWay", "POST");
