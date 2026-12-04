// projects: runs on the API (apps/api/src/modules/projects/projects.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/projects/projects.repository";

export const projectsRepo = remote<typeof Server.projectsRepo>("projects");
