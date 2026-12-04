// timesheets: runs on the API (apps/api/src/modules/timesheets/timesheets.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/timesheets/timesheets.repository";

export const timesheetsRepo = remote<typeof Server.timesheetsRepo>("timesheets");
