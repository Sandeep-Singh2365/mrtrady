// core: runs on the API (apps/api/src/modules/core/core.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/core/core.repository";

export const coreRepo = remote<typeof Server.coreRepo>("core");
