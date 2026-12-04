import { coreRepo } from "@/lib/repos/core";
import { keys } from "@/lib/queryKeys";
import { Pager } from "@/components/Pager";
import { ListState } from "@/components/ListState";
import { usePagedQuery } from "@/lib/use-paged-query";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { Del, Table } from "@/components/Kit";
import { unwrap } from "@/lib/data";
import { CertificateBody } from "@/components/Compliance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/certificates")({
  head: () => ({ meta: [{ title: "Compliance certificates — Mr Trady" }, { name: "description", content: "Manage certificates for your trade business in Mr Trady." }, { property: "og:title", content: "Compliance certificates — Mr Trady" }, { property: "og:description", content: "Manage certificates for your trade business." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Certs,
});

const KINDS: Record<string, { label: string; fields: string[] }> = {
  plumbing: { label: "Plumbing compliance certificate", fields: ["Address of work", "Type of work", "Standards complied with (AS/NZS 3500)", "Water / sanitary / drainage / gas", "Test results"] },
  electrical: { label: "Certificate of electrical safety", fields: ["Address of work", "Description of work", "Circuits tested", "Insulation resistance (MΩ)", "Earth continuity (Ω)", "RCD trip time (ms)", "Polarity correct"] },
  gas: { label: "Gas compliance certificate", fields: ["Address of work", "Appliance(s)", "Gas type (NG/LPG)", "Operating pressure (kPa)", "Leak test result", "Ventilation adequate"] },
};

function Certs() {
  const qc = useQueryClient();
  const [kind, setKind] = useState("plumbing");
  const [form, setForm] = useState<Record<string, string>>({});
  const [meta, setMeta] = useState({ cert_no: "", licence_no: "", practitioner: "", job_no: "" });
  const [view, setView] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [fKind, setFKind] = useState("");
  const pg = usePagedQuery("certs", { search, fKind }, (a, b) => {
    return coreRepo.certificatesPage({ search, fKind }, a, b);
  });
  const data = pg.rows;
  async function save() {
    if (!meta.licence_no || !meta.practitioner) { toast.error("Licence number and practitioner required"); return; }
    let job_id: string | null = null;
    if (meta.job_no) { const { data: j } = await coreRepo.jobIdByNumber(Number(meta.job_no)); job_id = j?.id ?? null; }
    const { error } = await coreRepo.createCertificate({ kind, cert_no: meta.cert_no || null, licence_no: meta.licence_no, practitioner: meta.practitioner, data: form, job_id });
    if (error) { toast.error(error.message); return; }
    toast.success("Certificate saved"); setForm({}); qc.invalidateQueries({ queryKey: [keys.certs] });
  }
  const shown = data.find((c) => c.id === view);
  return (
    <>
      <PageHeader title="Compliance certificates" subtitle="Plumbing, electrical safety and gas certificates with licence details. Print or save as PDF to lodge with your state regulator." />
      <div className="grid gap-6 p-6 lg:grid-cols-2 print:block">
        <div className="space-y-3 rounded-lg border bg-card p-5 print:hidden">
          <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={kind} onChange={(e) => { setKind(e.target.value); setForm({}); }}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
          <div className="grid grid-cols-2 gap-2">
            <Input placeholder="Certificate no." value={meta.cert_no} onChange={(e) => setMeta({ ...meta, cert_no: e.target.value })} />
            <Input placeholder="Job no. (optional)" value={meta.job_no} onChange={(e) => setMeta({ ...meta, job_no: e.target.value })} />
            <Input placeholder="Licence / registration no." value={meta.licence_no} onChange={(e) => setMeta({ ...meta, licence_no: e.target.value })} />
            <Input placeholder="Licensed practitioner" value={meta.practitioner} onChange={(e) => setMeta({ ...meta, practitioner: e.target.value })} />
          </div>
          {(KINDS[kind]?.fields ?? []).map((f) => <Input key={f} placeholder={f} value={form[f] ?? ""} onChange={(e) => setForm({ ...form, [f]: e.target.value })} />)}
          <Button onClick={save}>Save certificate</Button>
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2 print:hidden"><Input aria-label="Search certificates" placeholder="Search number, licence or practitioner…" className="max-w-xs" value={search} onChange={(e) => setSearch(e.target.value)} /><select aria-label="Certificate type" className="h-9 rounded-md border bg-background px-2 text-sm" value={fKind} onChange={(e) => setFKind(e.target.value)}><option value="">All types</option>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
          <div className="print:hidden"><ListState loading={pg.isLoading} error={pg.error} retry={pg.refetch} /><Table head={["Type", "No.", "Practitioner", "Issued", ""]} rows={data.map((c) => [KINDS[c.kind]?.label ?? c.kind, c.cert_no ?? "", c.practitioner ?? "", c.issued_on,
            <div key="a" className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setView(c.id)}>View</Button><Del onClick={async () => { const { error } = await coreRepo.deleteCertificate(c.id); if (error) { toast.error(error.message); return; } qc.invalidateQueries({ queryKey: [keys.certs] }); }} /></div>])} /><Pager {...pg} /></div>
          {shown && (
            <div className="space-y-2 rounded-lg border bg-card p-6">
              <h2 className="font-display text-xl font-bold">{KINDS[shown.kind]?.label ?? shown.kind}</h2>
              <p className="text-sm">Certificate no. {shown.cert_no ?? "—"} · Issued {shown.issued_on}</p>
              <CertificateBody data={shown.data} />
              <p className="pt-4 text-sm">I certify this work complies with the relevant standards and regulations.</p>
              <p className="text-sm">Practitioner: <b>{shown.practitioner}</b> · Licence {shown.licence_no}</p>
              <div className="mt-6 h-12 w-64 border-b text-xs text-muted-foreground">Signature</div>
              <Button className="print:hidden" onClick={() => window.print()}>Print / save PDF</Button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
