// workspace: runs on the API (apps/api/src/modules/workspace/workspace.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/workspace/workspace.repository";

export const workspaceRepo = remote<typeof Server.workspaceRepo>("workspace");
