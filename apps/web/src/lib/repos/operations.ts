// operations: runs on the API (apps/api/src/modules/operations/operations.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/operations/operations.repository";

export const operationsRepo = remote<typeof Server.operationsRepo>("operations");
