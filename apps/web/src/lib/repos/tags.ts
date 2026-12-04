// tags: runs on the API (apps/api/src/modules/tags/tags.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/tags/tags.repository";

export const tagsRepo = remote<typeof Server.tagsRepo>("tags");
