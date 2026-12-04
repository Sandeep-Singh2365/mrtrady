// jobServices: runs on the API (apps/api/src/modules/jobServices/jobServices.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/jobServices/jobServices.repository";
export * from "@mrtrady/domain/jobServices";

export const jobServicesRepo = remote<typeof Server.jobServicesRepo>("jobServices");
