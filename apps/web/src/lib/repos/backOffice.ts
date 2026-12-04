// backOffice: runs on the API (apps/api/src/modules/backOffice/backOffice.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/backOffice/backOffice.repository";

export const backOfficeRepo = remote<typeof Server.backOfficeRepo>("backOffice");
