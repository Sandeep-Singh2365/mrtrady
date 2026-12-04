// diagrams: runs on the API (apps/api/src/modules/diagrams/diagrams.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/diagrams/diagrams.repository";

export const diagramsRepo = remote<typeof Server.diagramsRepo>("diagrams");
