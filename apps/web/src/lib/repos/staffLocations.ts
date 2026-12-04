// staffLocations: runs on the API (apps/api/src/modules/staffLocations/staffLocations.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/staffLocations/staffLocations.repository";
export * from "@mrtrady/domain/staffLocations";

export const staffLocationsRepo = remote<typeof Server.staffLocationsRepo>("staffLocations");
