import { coreRepo } from "@/lib/repos/core";
import { keys } from "@/lib/queryKeys";
import { SavedFilters } from "@/components/SavedFilters";
import { Pager } from "@/components/Pager";
import { ContactActions } from "@/components/ContactActions";
import { createFileRoute, Link, useNavigate } from "@/compat/router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { useDraft } from "@/lib/useDraft";
import { AddressInput } from "@/components/AddressInput";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { usePagedQuery } from "@/lib/use-paged-query";
import { FirstRecord, ListState } from "@/components/ListState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BulkBar, SelectBox, useSelection } from "@/components/Bulk";
import { TagChips, TagFilter } from "@/components/Tags";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/clients/")({
  validateSearch: (s: Record<string, unknown>): { new?: boolean | undefined } => ({ new: s["new"] === true || s["new"] === "true" ? true : undefined }),
  head: () => ({ meta: [{ title: "Clients — Mr Trady" }, { name: "description", content: "Manage client contacts and sites in Mr Trady." }, { property: "og:title", content: "Clients — Mr Trady" }, { property: "og:description", content: "Manage client contacts and sites." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Clients,
});

function Clients() {
  const [q, setQ] = useState("");
  const quickNew = Route.useSearch().new;
  const navigateList = useNavigate();
  const [open, setOpen] = useState(!!quickNew);
  useEffect(() => { if (quickNew) setOpen(true); }, [quickNew]);
  const selection = useSelection();
  const [tag, setTag] = useState("");
  const [archived, setArchived] = useState(false);
  const pg = usePagedQuery("clients", { archived, tag, q }, (a, b) => {
    return coreRepo.clientsPage({ archived, tag, q }, a, b);
  });
  const list = pg.rows;
  return (
    <>
      <PageHeader title="Clients" subtitle={`${pg.total} matching clients`} actions={<Button onClick={() => setOpen(true)}>New client</Button>} />
      <div className="space-y-4 p-6">
        <SavedFilters list="clients" current={{ q: q || undefined, tag: tag || undefined, archived: archived || undefined }} onApply={(p) => { setQ(String(p["q"] ?? "")); setTag(String(p["tag"] ?? "")); setArchived(!!p["archived"]); }} />
        <div className="flex flex-wrap gap-2">
          <Input placeholder="Search clients" className="max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} />
          <TagFilter value={tag} onChange={setTag} />
          <Button size="sm" variant={archived ? "default" : "outline"} onClick={() => setArchived(!archived)}>{archived ? "Showing archived" : "Archived"}</Button>
          <label className="flex items-center gap-2 text-sm"><SelectBox label="Select all" checked={list.length > 0 && list.every((c) => selection.has(c.id))} onChange={(v) => selection.setAll(list.map((c) => c.id), v)} /> Select page</label>
        </div>
        <ListState loading={pg.isLoading} error={pg.error} retry={pg.refetch} />
        <FirstRecord show={!pg.isLoading && !pg.error && list.length === 0 && !q && !tag && !archived} title="No clients yet" hint="Add your customers and their site addresses. You can also add them while creating a job." action="+ Add your first client" onAction={() => setOpen(true)} />
        {!pg.isLoading && !pg.error && !list.length && <p className="text-sm text-muted-foreground">No clients match.</p>}
        <BulkBar table="clients" rows={list} selection={selection} queryKey="clients" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {pg.rows.map((c) => (
            <Link key={c.id} to="/clients/$id" params={{ id: c.id }} className="rounded-lg border bg-card p-4 hover:border-primary">
              <div className="flex items-start gap-2"><span onClick={(e) => e.preventDefault()}><SelectBox label={`Select ${c.name}`} checked={selection.has(c.id)} onChange={() => selection.toggle(c.id)} /></span><div className="font-semibold">{c.name}</div></div>
              <div className="mt-1"><TagChips tags={c.tags} /></div>
              <div className="text-sm text-muted-foreground">{c.contact_name} · {c.phone}</div>
              <div className="mt-2 flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground">{c.client_sites.length} site(s)</span><ContactActions phone={c.phone} email={c.email} /></div>
            </Link>
          ))}
        </div>
        <Pager {...pg} />
      </div>
      <NewClient open={open} onClose={() => { setOpen(false); if (quickNew) void navigateList({ to: "/clients", search: {} }); }} />
    </>
  );
}

function NewClient({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const draft = useDraft("new-client", { name: "", contact_name: "", email: "", phone: "", billing_address: "" }, { label: "New client", path: "/clients?new=true" });
  const f = draft.value; const setF = draft.setValue;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    let data: { id: string };
    try { data = await coreRepo.createClient(f); } catch (err) { toast.error(err); return; }
    qc.invalidateQueries({ queryKey: [keys.clients] });
    draft.clear();
    onClose();
    navigate({ to: "/clients/$id", params: { id: data.id } });
  }
  const field = (k: keyof typeof f, label: string, type = "text") => (
    <div className="space-y-1">
      <Label>{label}</Label>
      <Input type={type} required={k === "name"} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </div>
  );
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>New client</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-3">
          {field("name", "Client / company name")}
          {field("contact_name", "Contact person")}
          <div className="grid grid-cols-2 gap-3">
            {field("email", "Email", "email")}
            {field("phone", "Phone")}
          </div>
          <div className="space-y-1"><Label>Address (also added as first site)</Label><AddressInput value={f.billing_address} onChange={(v) => setF((x) => ({ ...x, billing_address: v }))} /></div>
          <Button className="w-full">Save client</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
