import { backOfficeRepo } from "@/lib/repos/backOffice";
import { keys } from "@/lib/queryKeys";
import { useState } from "react";
import { useServerFn } from "@/compat/server-fn";
import { getChannelStatus, sendOutbox } from "@/lib/messaging.functions";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { Table } from "@/components/Kit";
import { unwrap } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Pager } from "@/components/Pager";
import { ListState } from "@/components/ListState";
import { usePagedQuery } from "@/lib/use-paged-query";
import { readPage, searchTerm } from "@mrtrady/domain/paging";

export const Route = createFileRoute("/_authenticated/messages")({
  head: () => ({ meta: [{ title: "Messages — Mr Trady" }, { name: "description", content: "Manage messages for your trade business in Mr Trady." }, { property: "og:title", content: "Messages — Mr Trady" }, { property: "og:description", content: "Manage messages for your trade business." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Messages,
});

function Messages() {
  const qc = useQueryClient();
  const { data: templates = [] } = useQuery({ queryKey: [keys.templates], queryFn: async () => unwrap(await backOfficeRepo.templates()) });
  const [search, setSearch] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [fChannel, setFChannel] = useState("");
  const pg = usePagedQuery("message-log", { search, fStatus, fChannel }, (a, b) => {
    return backOfficeRepo.messageLogPage({ search, fStatus, fChannel }, a, b);
  });
  const log = pg.rows;

  const status = useQuery({ queryKey: [keys.channelStatus], queryFn: () => getChannelStatus() }).data;
  const send = useServerFn(sendOutbox);
  async function sendNow() {
    try { const r = await send(); toast.success(`Sent ${r.sent} · failed ${r.failed} · waiting ${r.waiting}`); qc.invalidateQueries({ queryKey: [keys.messageLog] }); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function runNow() {
    const [a, b, c] = await backOfficeRepo.runAutomations();
    const error = a.error ?? b.error ?? c.error;
    if (error) { toast.error(error.message); return; }
    toast.success(`Reminders checked · ${b.data ?? 0} recurring job(s) created`);
    qc.invalidateQueries();
  }

  return (
    <>
      <PageHeader title="Messages" subtitle="Templates, reminders and the outbox. Runs automatically every evening." actions={<><Button variant="outline" onClick={runNow}>Run reminders now</Button><Button onClick={sendNow}>Send queued now</Button></>} />
      <div className="p-6">
        <div className="mb-4 flex flex-wrap gap-3 text-sm">
          {([["Email", status?.email], ["SMS", status?.sms], ["Card payments", status?.payments]] as const).map(([l, on]) => (
            <span key={l} className={`rounded-full px-3 py-1 font-medium ${on ? "bg-success/15 text-success" : "bg-warning/20"}`}>{l}: {on ? "connected" : "not connected yet"}</span>
          ))}
        </div>
        {status && (!status.email || !status.sms) && <p className="mb-4 text-sm text-muted-foreground">Messages for channels that aren't connected wait in the outbox as "queued" and go out once connected.</p>}
        <Tabs defaultValue="outbox">
          <TabsList><TabsTrigger value="outbox">Outbox</TabsTrigger><TabsTrigger value="templates">Templates</TabsTrigger></TabsList>
          <TabsContent value="outbox" className="mt-4">
            <div className="flex flex-wrap gap-2"><Input aria-label="Search messages" placeholder="Search recipient or subject…" className="max-w-xs" value={search} onChange={(e) => setSearch(e.target.value)} /><select aria-label="Status" className="h-9 rounded-md border bg-background px-2 text-sm" value={fStatus} onChange={(e) => setFStatus(e.target.value)}><option value="">All statuses</option><option value="queued">Waiting</option><option value="sent">Sent</option><option value="failed">Failed</option></select><select aria-label="Channel" className="h-9 rounded-md border bg-background px-2 text-sm" value={fChannel} onChange={(e) => setFChannel(e.target.value)}><option value="">Email & text</option><option value="email">Email</option><option value="sms">Text</option></select></div>
            <ListState loading={pg.isLoading} error={pg.error} retry={pg.refetch} />
            <Table head={["When", "Type", "To", "Message", "Status"]} rows={log.map((m) => [format(new Date(m.created_at), "d MMM h:mm a"), m.channel.toUpperCase(), m.to_addr ?? "—", <div key="b" className="max-w-md"><div className="font-medium">{m.subject}</div><div className="text-xs text-muted-foreground">{m.body}</div></div>, <span key="s" title={m.error ?? ""} className={m.status === "failed" ? "text-destructive" : ""}>{m.status}{m.status === "failed" && m.attempts < 3 ? " (will retry)" : ""}</span>])} />
            <Pager {...pg} />
          </TabsContent>
          <TabsContent value="templates" className="mt-4 grid gap-4 md:grid-cols-2">
            {templates.map((t) => (
              <div key={t.id} className="space-y-2 rounded-lg border bg-card p-4">
                <div className="flex justify-between"><h3 className="font-semibold">{t.name}</h3><span className="text-xs uppercase text-muted-foreground">{t.channel}</span></div>
                {t.channel === "email" && <Input defaultValue={t.subject ?? ""} onBlur={async (e) => { const { error } = await backOfficeRepo.updateTemplate(t.id, { subject: e.target.value }); if (error) { toast.error(error.message); return; } qc.invalidateQueries({ queryKey: [keys.templates] }); toast.success("Saved"); }} />}
                <Textarea rows={4} defaultValue={t.body} onBlur={async (e) => { const { error } = await backOfficeRepo.updateTemplate(t.id, { body: e.target.value }); if (error) { toast.error(error.message); return; } qc.invalidateQueries({ queryKey: [keys.templates] }); toast.success("Saved"); }} />
                <p className="text-xs text-muted-foreground">Placeholders: {"{{client}} {{business}} {{job_no}} {{quote_no}} {{invoice_no}} {{date}} {{staff}} {{link}}"}</p>
              </div>
            ))}
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
