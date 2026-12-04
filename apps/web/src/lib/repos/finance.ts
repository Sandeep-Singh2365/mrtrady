// finance: runs on the API (apps/api/src/modules/finance/finance.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/finance/finance.repository";

export const financeRepo = remote<typeof Server.financeRepo>("finance");
