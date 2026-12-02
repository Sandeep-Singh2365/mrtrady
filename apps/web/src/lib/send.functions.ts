// Client stubs. The implementation runs in the API: apps/api/src/app/lib/send.functions.ts
// (served at /api/fn/send.<name>). Regenerate with: node scripts/port-web.mjs
import { serverFn } from "@/compat/server-fn";
import type * as impl from "./fn-types/send.functions";

export const sendDocument = serverFn<typeof impl.sendDocument>("send.sendDocument", "POST");
