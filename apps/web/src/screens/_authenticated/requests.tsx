import { listsRepo } from "@/lib/repos/lists";
import { createFileRoute, useNavigate } from "@/compat/router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { PageHeader, StatusPill } from "@/components/AppShell";
import { ShareLink } from "@/components/Kit";
import { useOrg } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pager } from "@/components/Pager";
import { ListState } from "@/components/ListState";
import { usePagedQuery } from "@/lib/use-paged-query";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { workflows } from "@/lib/repos/workflows";
import { invalidateFor } from "@/lib/queryKeys";
import { save } from "@/lib/save";

export const Route = createFileRoute("/_authenticated/requests")({
  head: () => ({ meta: [{ title: "Requests — Mr Trady" }] }),
  component: Requests,
});

function Requests() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: org } = useOrg();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("new");
  const pg = usePagedQuery("requests", { q, status }, (a, b) => {
    return listsRepo.requestsPage({ q, status }, a, b);
  });

  async function convert(id: string, to: "job" | "quote") {
    try {
      const newId = await workflows.convertRequest(id, to);
      invalidateFor(qc, "request");
      invalidateFor(qc, to, { id: newId });
      navigate(to === "job" ? { to: "/jobs/$id", params: { id: newId } } : { to: "/quotes/$id", params: { id: newId } });
    } catch (e) { toast.error((e as Error).message); }
  }
  async function archive(id: string) {
    if (await save(listsRepo.archiveRequest(id), "Archived")) invalidateFor(qc, "request");
  }

  return (
    <>
      <PageHeader title="Requests" subtitle="New work requests from your online booking page, before they become quotes or jobs." actions={<ShareLink path={`/book?b=${org?.org?.slug ?? ""}`} label="Booking page link" />} />
      <div className="space-y-3 p-4 sm:p-6">
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Search requests" placeholder="Search name, phone, email or details" value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1 sm:max-w-sm" />
          <select aria-label="Status" className="h-10 rounded-md border bg-background px-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="new">New</option><option value="converted">Converted</option><option value="archived">Archived</option><option value="">All</option>
          </select>
        </div>
        <ListState loading={pg.isLoading} error={pg.error} retry={pg.refetch} />
        {!pg.isLoading && pg.rows.length === 0 && <p className="text-muted-foreground">No requests here. Share your booking page link with customers.</p>}
        {pg.rows.map((r) => (
          <div key={r.id} className="rounded-lg border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold">{r.name} <StatusPill status={r.status === "new" ? "sent" : r.status === "converted" ? "accepted" : "draft"} label={r.status} /></div>
                <div className="break-words text-sm text-muted-foreground">{[r.phone, r.email, r.address].filter(Boolean).join(" · ")}</div>
                <div className="text-xs text-muted-foreground">Received {format(new Date(r.created_at), "d MMM h:mm a")} via {r.source}{r.preferred_time ? ` · prefers ${format(new Date(r.preferred_time), "EEE d MMM h:mm a")}` : ""}</div>
              </div>
              {r.status === "new" && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => convert(r.id, "quote")}>Create quote</Button>
                  <Button onClick={() => convert(r.id, "job")}>Create job</Button>
                  <Button variant="ghost" onClick={() => archive(r.id)}>Archive</Button>
                </div>
              )}
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm">{r.description}</p>
          </div>
        ))}
        <Pager {...pg} />
      </div>
    </>
  );
}
