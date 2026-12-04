// compliance: runs on the API (apps/api/src/modules/compliance/compliance.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/compliance/compliance.repository";

export const complianceRepo = remote<typeof Server.complianceRepo>("compliance");
