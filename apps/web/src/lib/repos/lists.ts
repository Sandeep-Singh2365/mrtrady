// lists: runs on the API (apps/api/src/modules/lists/lists.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/lists/lists.repository";

export const listsRepo = remote<typeof Server.listsRepo>("lists");
