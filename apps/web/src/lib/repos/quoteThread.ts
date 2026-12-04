// quoteThread: runs on the API (apps/api/src/modules/quoteThread/quoteThread.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/quoteThread/quoteThread.repository";

export const quoteThreadRepo = remote<typeof Server.quoteThreadRepo>("quoteThread");
