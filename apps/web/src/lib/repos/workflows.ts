// workflows: runs on the API (apps/api/src/modules/workflows/workflows.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/workflows/workflows.repository";
export * from "@mrtrady/domain/workflows";

export const workflows = remote<typeof Server.workflows>("workflows");
