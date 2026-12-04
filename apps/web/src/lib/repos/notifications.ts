// notifications: runs on the API (apps/api/src/modules/notifications/notifications.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/notifications/notifications.repository";

export const notificationsRepo = remote<typeof Server.notificationsRepo>("notifications");
