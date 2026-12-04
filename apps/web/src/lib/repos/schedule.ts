// schedule: runs on the API (apps/api/src/modules/schedule/schedule.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/schedule/schedule.repository";

export const scheduleRepo = remote<typeof Server.scheduleRepo>("schedule");
