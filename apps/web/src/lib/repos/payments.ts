// payments: runs on the API (apps/api/src/modules/payments/payments.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/payments/payments.repository";

export const paymentsRepo = remote<typeof Server.paymentsRepo>("payments");
