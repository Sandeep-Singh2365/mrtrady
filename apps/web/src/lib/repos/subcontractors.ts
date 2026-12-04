// subcontractors: runs on the API (apps/api/src/modules/subcontractors/subcontractors.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/subcontractors/subcontractors.repository";
export * from "@mrtrady/domain/subcontractors";

export const subcontractorsRepo = remote<typeof Server.subcontractorsRepo>("subcontractors");
