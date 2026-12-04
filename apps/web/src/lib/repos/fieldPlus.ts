// fieldPlus: runs on the API (apps/api/src/modules/fieldPlus/fieldPlus.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/fieldPlus/fieldPlus.repository";
export * from "@mrtrady/domain/fieldPlus";

export const fieldPlusRepo = remote<typeof Server.fieldPlusRepo>("fieldPlus");
export const geoRepo = remote<typeof Server.geoRepo>("geo");
export const summaryRepo = remote<typeof Server.summaryRepo>("summary");
export const dispatchRepo = remote<typeof Server.dispatchRepo>("dispatch");
