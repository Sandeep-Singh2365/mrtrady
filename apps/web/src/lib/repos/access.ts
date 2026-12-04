// access: runs on the API (apps/api/src/modules/access/access.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/access/access.repository";

export const accessRepo = remote<typeof Server.accessRepo>("access");
