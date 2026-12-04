// divisions: runs on the API (apps/api/src/modules/divisions/divisions.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/divisions/divisions.repository";

export const divisionsRepo = remote<typeof Server.divisionsRepo>("divisions");
