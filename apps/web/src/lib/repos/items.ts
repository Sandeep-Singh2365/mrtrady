// items: runs on the API (apps/api/src/modules/items/items.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/items/items.repository";
export * from "@mrtrady/domain/items";

export const itemsRepo = remote<typeof Server.itemsRepo>("items");
