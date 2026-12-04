import { keys } from "@/lib/queryKeys";
import { moveStatus } from "@/lib/repos/statusGuard";
import { nextStatuses } from "@mrtrady/domain/stateMachines";
import { Pager } from "@/components/Pager";
import { ListState } from "@/components/ListState";
import { usePagedQuery } from "@/lib/use-paged-query";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { ClientPicker, useClient } from "@/components/ClientPicker";
import { operationsRepo } from "@/lib/repos/operations";
import { rows } from "@/lib/repos/rows";
import { PageHeader, StatusPill } from "@/components/AppShell";
import { Del, ShareLink, Table } from "@/components/Kit";
import { unwrap } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/contracts")({
  head: () => ({ meta: [{ title: "Contracts — Mr Trady" }] }),
  component: Contracts,
});

const TEMPLATES: Record<string, string> = {
  "Service agreement": "This agreement is between {business} and {client}.\n\n1. Scope of work: as described in the attached quote.\n2. Payment: invoices are due within the stated payment terms.\n3. Variations: any change to the scope must be agreed in writing before work proceeds.\n4. Warranty: workmanship is guaranteed for 12 months from completion.\n5. Access: the client will provide safe access to the site at agreed times.",
  "Maintenance contract": "{business} will provide scheduled maintenance visits for {client} as listed in the service plan.\n\n1. Term: 12 months, renewing automatically unless cancelled with 30 days' notice.\n2. Visits: as scheduled; extra call-outs are charged at standard rates.\n3. Payment: billed per the agreed schedule.",
  "Subcontractor agreement": "{client} engages {business} as an independent subcontractor.\n\n1. The subcontractor holds current licences and public liability insurance.\n2. Work is completed to the relevant Australian Standards.\n3. Payment within 30 days of an approved invoice.",
};

function Contracts() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const pg = usePagedQuery("contracts", { search }, (a, b) => operationsRepo.contractsPage(search, a, b));
  const data = pg.rows;
  const { data: biz } = useQuery({ queryKey: [keys.settings], queryFn: async () => unwrap(await operationsRepo.businessSettings()) });
  const [f, setF] = useState({ client_id: "", title: "", body: "" });
  const { data: picked } = useClient(f.client_id);
  const [view, setView] = useState<(typeof data)[number] | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: [keys.contracts] });
  function applyTemplate(name: string) {
    const cname = picked?.name ?? "the client";
    setF({ ...f, title: name, body: TEMPLATES[name]!.replaceAll("{business}", biz?.name ?? "us").replaceAll("{client}", cname) });
  }
  return (
    <>
      <PageHeader title="Contracts" subtitle="Write a contract, send the signing link, and keep the signed copy." />
      <div className="grid gap-6 p-6 lg:grid-cols-[1fr_1.4fr]">
        <form className="space-y-2 rounded-lg border bg-card p-5" onSubmit={async (e) => {
          e.preventDefault();
          const { error } = await rows("contracts").insert({ client_id: f.client_id || null, title: f.title, body: f.body, status: "sent" });
          if (error) { toast.error(error.message); return; }
          toast.success("Contract ready — copy its signing link from the list"); setF({ client_id: "", title: "", body: "" }); refresh();
        }}>
          <h3 className="font-semibold">New contract</h3>
          <ClientPicker placeholder="Client…" value={f.client_id} onChange={(id) => setF({ ...f, client_id: id })} />
          <div className="flex flex-wrap gap-1">{Object.keys(TEMPLATES).map((t) => <Button key={t} type="button" size="sm" variant="outline" onClick={() => applyTemplate(t)}>{t}</Button>)}</div>
          <Input required placeholder="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <Textarea required rows={10} placeholder="Contract text" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
          <Button className="w-full">Create & get signing link</Button>
        </form>
        <div className="space-y-3">
          <Input aria-label="Search" placeholder="Search contracts…" className="max-w-xs" value={search} onChange={(e) => setSearch(e.target.value)} />
          <ListState loading={pg.isLoading} error={pg.error} retry={pg.refetch} />
          <Table head={["Contract", "Client", "Status", "Link", ""]} rows={data.map((c) => [
            <button key="t" className="text-left font-medium hover:text-primary" onClick={() => setView(c)}>{c.title}</button>,
            c.clients?.name ?? "—",
            <span key="s"><StatusPill status={c.status === "signed" ? "accepted" : c.status === "active" ? "accepted" : "sent"} label={c.status} />{c.signed_at && <div className="text-xs text-muted-foreground">{c.signer_name}, {format(new Date(c.signed_at), "d MMM yyyy h:mm a")}</div>}<select aria-label={`Status for ${c.title}`} className="mt-1 h-8 rounded border bg-background px-1 text-xs" value={c.status} onChange={async (e) => { try { await moveStatus("contract", c.id, c.status, e.target.value); refresh(); } catch (err) { toast.error((err as Error).message); } }}><option>{c.status}</option>{nextStatuses("contract", c.status).map((s) => <option key={s}>{s}</option>)}</select></span>,
            c.status === "sent" ? <ShareLink key="l" path={`/sign/${c.token}`} label="Signing link" /> : "—",
            <Del key="d" onClick={async () => { if (!confirm("Delete this contract?")) return; await rows("contracts").remove(c.id); refresh(); }} />,
          ])} />
          <Pager {...pg} />
          {view && (
            <div className="space-y-3 rounded-lg border bg-card p-6">
              <div className="flex justify-between"><h3 className="text-lg font-bold">{view.title}</h3><Button size="sm" variant="ghost" className="no-print" onClick={() => window.print()}>Print</Button></div>
              <p className="whitespace-pre-wrap text-sm">{view.body}</p>
              {view.signature && <div className="border-t pt-3 text-sm"><img src={view.signature} alt="Signature" className="h-20" /><div>Signed by {view.signer_name} on {format(new Date(view.signed_at!), "d MMM yyyy h:mm a")}</div></div>}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
