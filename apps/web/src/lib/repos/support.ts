// support: runs on the API (apps/api/src/modules/support/support.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/support/support.repository";

export const supportRepo = remote<typeof Server.supportRepo>("support");
