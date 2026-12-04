// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/clients.ts
// The new site is put on the map by the browser afterwards (lib/geo.geocodeSiteLater), as before.
import { unwrap } from "@mrtrady/domain/results";
import { db } from "../../data-access/request-db";
import type { ClientOption, ClientWithSites } from "@mrtrady/domain/clients";
import { CLIENT_SEARCH_LIMIT, safeTerm } from "@mrtrady/domain/clients";

export const clientsRepo = {
  async search(term: string, opts: { withPhone?: boolean; limit?: number } = {}): Promise<ClientOption[]> {
    let q = db.from("clients").select("id,name,phone,email").order("name").order("id").limit(opts.limit ?? CLIENT_SEARCH_LIMIT);
    const t = safeTerm(term);
    if (t) q = q.or(`name.ilike.%${t}%,email.ilike.%${t}%,phone.ilike.%${t}%`);
    if (opts.withPhone) q = q.not("phone", "is", null);
    return unwrap(await q) as ClientOption[];
  },
  /** Names for just the ids on screen (one small query). */
  async names(ids: string[]): Promise<Record<string, string>> {
    const uniq = [...new Set(ids.filter(Boolean))];
    if (!uniq.length) return {};
    const rows = unwrap(await db.from("clients").select("id,name").in("id", uniq)) as { id: string; name: string }[];
    return Object.fromEntries(rows.map((c) => [c.id, c.name]));
  },
  /** Quick-add from a picker: client + main site in one transaction. */
  async quickCreate(input: { name: string; phone: string; address: string }): Promise<ClientOption> {
    const name = input.name.trim();
    if (!name) throw new Error("Enter the client's name");
    const row = { name, phone: input.phone.trim() || null, billing_address: input.address.trim() || null };
    const { data, error } = await db.rpc("create_client_with_site", { _client: row as never, _site_address: input.address.trim() });
    if (error) throw error;
    return { id: data as string, name, phone: row.phone, email: null };
  },
  async addSite(client_id: string, address: string): Promise<string> {
    const r = await db.from("client_sites").insert({ client_id, label: "Site", address: address.trim() }).select("id").single();
    const id = (unwrap(r) as { id: string }).id;
    return id;
  },
  /** Set or clear the bill-to account (agent / landlord / head office). */
  async setBillingClient(id: string, billingId: string | null) {
    if (billingId === id) throw new Error("A client can't bill to itself");
    unwrap(await db.from("clients").update({ billing_client_id: billingId }).eq("id", id));
  },
  async get(id: string): Promise<ClientWithSites | null> {
    const r = await db.from("clients").select("id,name,phone,email,client_sites(id,label,address)").eq("id", id).maybeSingle();
    return (unwrap(r) ?? null) as ClientWithSites | null;
  },
};
