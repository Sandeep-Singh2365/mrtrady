// customFields: runs on the API (apps/api/src/modules/customFields/customFields.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/customFields/customFields.repository";
export * from "@mrtrady/domain/customFields";

export const customFieldsRepo = remote<typeof Server.customFieldsRepo>("customFields");
