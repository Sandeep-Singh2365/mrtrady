// businessExport: runs on the API (apps/api/src/modules/businessExport/businessExport.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/businessExport/businessExport.repository";
export * from "@mrtrady/domain/businessExport";

export const businessExportRepo = remote<typeof Server.businessExportRepo>("businessExport");
