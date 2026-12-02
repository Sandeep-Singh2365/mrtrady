import { accountRepo } from "@/lib/repos/account";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { ArrowLeft, Check, CheckCheck, Phone } from "lucide-react";
import { ClientPicker, useClient, useClientNames } from "@/components/ClientPicker";
import { PageHeader } from "@/components/AppShell";
import { unwrap } from "@/lib/data";
import { qk } from "@/lib/queryKeys";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/inbox")({
  head: () => ({ meta: [{ title: "Text inbox — Mr Trady" }] }),
  component: Inbox,
});

const THREAD_PAGE = 50;

function Inbox() {
  const qc = useQueryClient();
  const [sel, setSel] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [historySize, setHistorySize] = useState(THREAD_PAGE);
  // Conversation list: only the latest message per client (database-side), polled while visible.
  const { data: threads = [] } = useQuery({
    queryKey: qk.inbox.threads,
    refetchInterval: () => (typeof document !== "undefined" && document.visibilityState === "visible" ? 15000 : false),
    queryFn: async () => unwrap(await accountRepo.smsThreads()),
  });
  // Open conversation: only its most recent messages; older history loads on request.
  const { data: thread = [] } = useQuery({
    queryKey: [...qk.inbox.thread(sel ?? ""), historySize],
    enabled: !!sel,
    refetchInterval: () => (typeof document !== "undefined" && document.visibilityState === "visible" ? 15000 : false),
    queryFn: async () => unwrap(await accountRepo.smsThread(sel!, historySize + 1)),
  });
  const hasOlder = thread.length > historySize;
  const shown = thread.slice(0, historySize).reverse();
  const { data: client } = useClient(sel);
  const names = useClientNames(threads.map((t) => t.client_id));
  const pick = (id: string) => { setSel(id); setHistorySize(THREAD_PAGE); };
  async function send() {
    if (!client?.phone || !text.trim()) return;
    const { error } = await accountRepo.queueSms(client.id, client.phone, text);
    if (error) { toast.error(error.message); return; }
    setText("");
    qc.invalidateQueries({ queryKey: qk.inbox.threads });
    qc.invalidateQueries({ queryKey: qk.inbox.thread(client.id) });
  }
  async function logCall() {
    if (!client) return;
    const notes = prompt("Call notes"); if (notes === null) return;
    const { error } = await accountRepo.logCall(client.id, client.phone, notes);
    if (error) toast.error(error.message); else toast.success("Call logged");
  }
  return (
    <>
      <PageHeader title="Text inbox" subtitle="Chat with clients by text. Replies arrive here once text messages are connected." />
      <div className="grid h-[calc(100dvh-12rem)] gap-4 p-3 sm:p-6 md:h-[calc(100vh-10rem)] md:grid-cols-[280px_1fr]">
        <div className={`space-y-1 overflow-y-auto rounded-lg border bg-card p-2 ${sel ? "hidden md:block" : ""}`}>
          <ClientPicker className="mb-2" ariaLabel="New conversation" placeholder="New conversation…" withPhone value="" onChange={(id) => id && pick(id)} />
          {threads.map((t) => (
            <button key={t.client_id} onClick={() => pick(t.client_id)} className={`w-full rounded-md p-2 text-left text-sm hover:bg-muted ${sel === t.client_id ? "bg-muted" : ""}`}>
              <div className="flex justify-between gap-2"><span className="truncate font-medium">{names[t.client_id] ?? "Client"}</span><span className="shrink-0 text-[10px] text-muted-foreground">{format(new Date(t.created_at), "d MMM")}</span></div>
              <div className="truncate text-xs text-muted-foreground">{t.body}</div>
            </button>
          ))}
          {threads.length === 0 && <p className="p-2 text-xs text-muted-foreground">No conversations yet.</p>}
        </div>
        <div className={`flex min-h-0 flex-col rounded-lg border bg-card ${sel ? "" : "hidden md:flex"}`}>
          {client ? (
            <>
              <div className="flex items-center justify-between gap-2 border-b p-2 sm:p-3">
                <div className="flex min-w-0 items-center gap-1"><Button size="icon" variant="ghost" className="md:hidden" aria-label="Back to conversations" onClick={() => setSel(null)}><ArrowLeft /></Button><b className="truncate">{client.name}</b></div>
                <div className="flex shrink-0 gap-2"><a href={`tel:${client.phone}`}><Button size="sm" variant="outline"><Phone /> Call</Button></a><Button size="sm" variant="outline" onClick={logCall}>Log call</Button></div>
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto p-4">
                {hasOlder && <div className="text-center"><Button size="sm" variant="ghost" onClick={() => setHistorySize(historySize + THREAD_PAGE)}>Load older messages</Button></div>}
                {shown.map((m) => {
                  const inbound = m.status === "received";
                  return (
                    <div key={m.id} className={`flex ${inbound ? "justify-start" : "justify-end"}`}>
                      <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${inbound ? "bg-muted" : "bg-primary text-primary-foreground"}`}>
                        <p className="whitespace-pre-wrap break-words">{m.body}</p>
                        <p className="mt-1 flex items-center justify-end gap-1 text-[10px] opacity-70">{format(new Date(m.created_at), "d MMM h:mm a")}{!inbound && (m.status === "sent" || m.status === "delivered" ? <CheckCheck className="h-3 w-3" /> : m.status === "failed" ? "failed" : <Check className="h-3 w-3" />)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <form className="flex gap-2 border-t p-3" onSubmit={(e) => { e.preventDefault(); send(); }}><Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message" /><Button type="submit">Send</Button></form>
            </>
          ) : <p className="m-auto text-muted-foreground">Pick a conversation.</p>}
        </div>
      </div>
    </>
  );
}
