// business: runs on the API (apps/api/src/modules/business/business.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/business/business.repository";

export const businessRepo = remote<typeof Server.businessRepo>("business");
