/** Domain hooks for the quote and invoice detail screens: data, refresh and field saves. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { keys } from "@/lib/queryKeys";
import { unwrap } from "@/lib/data";
import { documentDetailRepo } from "@/lib/repos/settingsAdmin";
import { rows } from "@/lib/repos/rows";
import type { TablesUpdate } from "@mrtrady/domain/database.types";
import { useSettings } from "@/lib/data";
import { mergeBrand, type DocBusiness } from "@/lib/docLayout";

export function useQuoteDetail(id: string) {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: [keys.quote, id], queryFn: async () => unwrap(await documentDetailRepo.quote(id)) });
  const refresh = () => { qc.invalidateQueries({ queryKey: [keys.quote, id] }); qc.invalidateQueries({ queryKey: [keys.quotes] }); };
  const patch = async (p: TablesUpdate<"quotes">) => { const r = await rows("quotes").update(id, p); refresh(); return r; };
  return { quote: query.data, refresh, patch };
}

export function useInvoiceDetail(id: string) {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: [keys.invoice, id], queryFn: async () => unwrap(await documentDetailRepo.invoice(id)) });
  const refresh = () => { for (const k of [[keys.invoice, id], [keys.invoices], [keys.jobs]]) qc.invalidateQueries({ queryKey: k }); };
  const patch = async (p: TablesUpdate<"invoices">) => { const r = await rows("invoices").update(id, p); refresh(); return r; };
  return { invoice: query.data, refresh, patch };
}

/** Letterhead + job/site context for a printed quote or invoice (division branding applied). */
export function useDocumentContext(opts: { jobId?: string | null | undefined; divisionId?: string | null | undefined }) {
  const { data: settings } = useSettings();
  const job = useQuery({ queryKey: [keys.jobs, opts.jobId, "doc-context"], enabled: !!opts.jobId, staleTime: 60_000, queryFn: async () => unwrap(await documentDetailRepo.jobContext(opts.jobId!)) });
  const division = useQuery({ queryKey: [keys.divisions, opts.divisionId, "doc-brand"], enabled: !!opts.divisionId, staleTime: 300_000, queryFn: async () => unwrap(await documentDetailRepo.division(opts.divisionId!)) });
  const business: DocBusiness | undefined = settings ? mergeBrand(settings as DocBusiness, division.data ?? null) : undefined;
  const j = job.data as { job_no: number; title: string; description: string | null; client_sites: { label: string; address: string } | null } | undefined;
  return {
    business,
    job: j ? { number: `${settings?.job_prefix ?? "#"}${j.job_no}`, title: j.title, description: j.description } : undefined,
    site: j?.client_sites ? { name: j.client_sites.label, address: j.client_sites.address } : undefined,
  };
}
