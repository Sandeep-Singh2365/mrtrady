// Client stubs. The implementation runs in the API: apps/api/src/app/lib/connections.functions.ts
// (served at /api/fn/connections.<name>). Regenerate with: node scripts/port-web.mjs
import { serverFn } from "@/compat/server-fn";
import type * as impl from "./fn-types/connections.functions";

export const connectionsReady = serverFn<typeof impl.connectionsReady>("connections.connectionsReady", "GET");
export const startConnect = serverFn<typeof impl.startConnect>("connections.startConnect", "POST");
export const disconnect = serverFn<typeof impl.disconnect>("connections.disconnect", "POST");
export const syncNow = serverFn<typeof impl.syncNow>("connections.syncNow", "POST");
export const sendToTerminal = serverFn<typeof impl.sendToTerminal>("connections.sendToTerminal", "POST");
export const startTapToPay = serverFn<typeof impl.startTapToPay>("connections.startTapToPay", "POST");
export const invoicePayLink = serverFn<typeof impl.invoicePayLink>("connections.invoicePayLink", "POST");
export const checkTerminal = serverFn<typeof impl.checkTerminal>("connections.checkTerminal", "POST");
export const testPush = serverFn<typeof impl.testPush>("connections.testPush", "POST");
