import { keys } from "@/lib/queryKeys";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@/compat/router";
import { subcontractorsRepo } from "@/lib/repos/subcontractors";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { money, today } from "@mrtrady/domain/money";
import { useMe } from "@/lib/auth";
import { toast } from "@/lib/toast";
import { usePagedQuery } from "@/lib/use-paged-query";
import { Pager } from "@/components/Pager";
import { MobileRow } from "@/components/MobileTable";
import { CustomFields } from "@/components/CustomFields";
import { workflows } from "@/lib/repos/workflows";
import { moveStatus } from "@/lib/repos/statusGuard";

export const Route = createFileRoute("/_authenticated/subcontractor-bills")({
  head: () => ({ meta: [{ title: "Subcontractor bills — Mr Trady" }] }),
  component: SubBills,
});

function SubBills() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const [jobId, setJobId] = useState("");
  const [desc, setDesc] = useState("");
  const [hours, setHours] = useState("");
  const [amount, setAmount] = useState("");
  const [status, setStatus] = useState("");
  const pg = usePagedQuery("subcontractor-bills", { status }, (from, to) => subcontractorsRepo.list(from, to, status));
  const rows = pg.rows;
  const { data: jobs = [] } = useQuery({ queryKey: [keys.jobs, "subbill"], queryFn: () => subcontractorsRepo.openJobs() });
  const refresh = () => { qc.invalidateQueries({ queryKey: [keys.subBills] }); qc.invalidateQueries({ queryKey: [keys.bills] }); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await subcontractorsRepo.submit({ job_id: jobId, description: desc, hours: +hours, amount: +amount });
      setDesc(""); setHours(""); setAmount(""); refresh(); toast.success("Bill submitted for approval");
    } catch (e) { toast.error((e as Error).message); }
  }
  async function approve(id: string) {
    try { await workflows.approveSubcontractorBill(id); refresh(); toast.success("Supplier bill created and subcontractor bill approved"); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function reject(id: string, from: string) {
    try { await moveStatus("subcontractor_bill", id, from, "rejected"); refresh(); toast.success("Bill rejected"); }
    catch (e) { toast.error((e as Error).message); }
  }

  return <>
    <PageHeader title="Subcontractor bills" subtitle="Subbies submit time and costs; the office approves them into accounts payable" />
    <div className="flex flex-wrap items-center gap-2 px-4 pt-4 sm:px-6"><span className="text-sm text-muted-foreground">Filter</span><select aria-label="Bill status" className="h-9 rounded-md border bg-background px-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{["submitted", "approved", "rejected", "paid"].map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}</select></div>
    <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-3">
        {rows.map((b) => <div key={b.id} className="rounded-lg border bg-card p-4">
          <div className="hidden flex-wrap items-center gap-3 md:flex">
            <span className="font-mono text-xs text-muted-foreground">SUB-{b.id.slice(0, 6).toUpperCase()}</span>
            <div className="flex-1"><p className="font-medium">{b.description}</p><p className="text-xs text-muted-foreground">{b.profiles?.full_name} · Job #{b.jobs?.job_no} {b.jobs?.title}</p></div>
            <span className="text-sm">{b.hours}h</span><b>{money(b.amount)}</b><span className="rounded bg-secondary px-2 py-0.5 text-xs capitalize">{b.status}</span>
            {me?.isOffice && b.status === "submitted" && <div className="flex gap-1"><Button size="sm" onClick={() => approve(b.id)}>Approve</Button><Button size="sm" variant="ghost" onClick={() => reject(b.id, b.status)}>Reject</Button></div>}
          </div>
          <div className="md:hidden"><MobileRow title={b.description} subtitle={`${b.profiles?.full_name} · Job #${b.jobs?.job_no}`} meta={`${b.hours}h · ${money(b.amount)} · ${b.status}`} actions={me?.isOffice && b.status === "submitted" ? <div className="flex gap-1"><Button size="sm" onClick={() => approve(b.id)}>Approve</Button><Button size="sm" variant="ghost" onClick={() => reject(b.id, b.status)}>Reject</Button></div> : undefined} /></div>
          <details className="no-print mt-3 border-t pt-2"><summary className="cursor-pointer text-xs text-muted-foreground">Extra fields</summary><div className="mt-2"><CustomFields entity="subcontractor_bill" id={b.id} values={b.custom_values as Record<string, unknown>} /></div></details>
        </div>)}
        {!rows.length && <p className="p-6 text-center text-sm text-muted-foreground">No bills found.</p>}
        <Pager {...pg} />
      </div>
      <form onSubmit={submit} className="h-fit space-y-3 rounded-lg border bg-card p-4">
        <h3 className="font-semibold">Submit a bill</h3>
        <select className="h-10 w-full rounded-md border bg-background px-2" value={jobId} onChange={(e) => setJobId(e.target.value)} required><option value="">Job…</option>{jobs.map((j) => <option key={j.id} value={j.id}>#{j.job_no} {j.title}</option>)}</select>
        <Input placeholder="Work description" value={desc} onChange={(e) => setDesc(e.target.value)} required />
        <Input type="number" min="0" step="0.25" inputMode="decimal" placeholder="Hours" value={hours} onChange={(e) => setHours(e.target.value)} required />
        <Input type="number" min="0" step="0.01" inputMode="decimal" placeholder={`Amount ($AUD)`} value={amount} onChange={(e) => setAmount(e.target.value)} required />
        <p className="text-xs text-muted-foreground">Submitted {today()}</p><Button type="submit" className="w-full">Submit for approval</Button>
      </form>
    </div>
  </>;
}
