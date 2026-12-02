// Client stubs. The implementation runs in the API: apps/api/src/app/lib/voice.functions.ts
// (served at /api/fn/voice.<name>). Regenerate with: node scripts/port-web.mjs
import { serverFn } from "@/compat/server-fn";
import type * as impl from "./fn-types/voice.functions";

export const transcribeMemo = serverFn<typeof impl.transcribeMemo>("voice.transcribeMemo", "POST");
