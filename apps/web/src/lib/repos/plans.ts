// plans: runs on the API (apps/api/src/modules/plans/plans.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/plans/plans.repository";

export const plansRepo = remote<typeof Server.plansRepo>("plans");
export const publicPlansRepo = remote<typeof Server.publicPlansRepo>("publicPlans");
