// Shared clients types and rules (API repository + web app).
import { unwrap } from "./results";

export type ClientOption = { id: string; name: string; phone: string | null; email: string | null };
export type ClientWithSites = ClientOption & { client_sites: { id: string; label: string | null; address: string | null }[] };
export const CLIENT_SEARCH_LIMIT = 20;
/** Escape PostgREST `or()` / ilike special characters so a typed name can't change the filter. */
export function safeTerm(term: string) {
  return term.trim().replace(/[%_,()*\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}
