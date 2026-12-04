// filters: runs on the API (apps/api/src/modules/filters/filters.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/filters/filters.repository";

export const filtersRepo = remote<typeof Server.filtersRepo>("filters");
