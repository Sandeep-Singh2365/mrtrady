// platform: runs on the API (apps/api/src/modules/platform/platform.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/platform/platform.repository";

export const platformRepo = remote<typeof Server.platformRepo>("platform");
