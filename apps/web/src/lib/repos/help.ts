// help: runs on the API (apps/api/src/modules/help/help.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/help/help.repository";

export const helpRepo = remote<typeof Server.helpRepo>("help");
