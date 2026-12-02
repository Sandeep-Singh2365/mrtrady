// Client stubs. The implementation runs in the API: apps/api/src/app/lib/hub.functions.ts
// (served at /api/fn/hub.<name>). Regenerate with: node scripts/port-web.mjs
import { serverFn } from "@/compat/server-fn";
import type * as impl from "./fn-types/hub.functions";

export const requestHubLink = serverFn<typeof impl.requestHubLink>("hub.requestHubLink", "POST");
export const openHub = serverFn<typeof impl.openHub>("hub.openHub", "POST");
export const officeHubLink = serverFn<typeof impl.officeHubLink>("hub.officeHubLink", "POST");
export const hubRequestWork = serverFn<typeof impl.hubRequestWork>("hub.hubRequestWork", "POST");
export const getContract = serverFn<typeof impl.getContract>("hub.getContract", "GET");
export const signContract = serverFn<typeof impl.signContract>("hub.signContract", "POST");
export const startMembershipBilling = serverFn<typeof impl.startMembershipBilling>("hub.startMembershipBilling", "POST");
export const hubUpdateDetails = serverFn<typeof impl.hubUpdateDetails>("hub.hubUpdateDetails", "POST");
