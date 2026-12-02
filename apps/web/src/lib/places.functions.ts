// Client stubs. The implementation runs in the API: apps/api/src/app/lib/places.functions.ts
// (served at /api/fn/places.<name>). Regenerate with: node scripts/port-web.mjs
import { serverFn } from "@/compat/server-fn";
import type * as impl from "./fn-types/places.functions";

export const placeSuggest = serverFn<typeof impl.placeSuggest>("places.placeSuggest", "POST");
export const placeDetails = serverFn<typeof impl.placeDetails>("places.placeDetails", "POST");
