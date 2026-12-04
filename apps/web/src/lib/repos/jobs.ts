// jobs: runs on the API (apps/api/src/modules/jobs/jobs.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/jobs/jobs.repository";
export * from "@mrtrady/domain/jobs";

export const jobsRepo = remote<typeof Server.jobsRepo>("jobs");
