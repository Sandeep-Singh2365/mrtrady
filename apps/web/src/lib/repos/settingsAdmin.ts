// settingsAdmin: runs on the API (apps/api/src/modules/settingsAdmin/settingsAdmin.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/settingsAdmin/settingsAdmin.repository";

export const setupRepo = remote<typeof Server.setupRepo>("setup");
export const staffRepo = remote<typeof Server.staffRepo>("staff");
export const customiseRepo = remote<typeof Server.customiseRepo>("customise");
export const documentDetailRepo = remote<typeof Server.documentDetailRepo>("documentDetail");
