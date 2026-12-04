// clients: runs on the API (apps/api/src/modules/clients/clients.repository.ts); this file is the typed browser side.
import { remote, withLocal } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/clients/clients.repository";
export * from "@mrtrady/domain/clients";

import { geocodeSiteLater } from "@/lib/geo";

const server = remote<typeof Server.clientsRepo>("clients");
export const clientsRepo = withLocal(remote<typeof Server.clientsRepo>("clients"), {
  // Saved on the API, then put on the map from the browser (OpenStreetMap lookup).
  async addSite(client_id: string, address: string): Promise<string> {
    const id = await server.addSite(client_id, address);
    geocodeSiteLater(id, address);
    return id;
  },
});
