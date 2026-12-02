import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { MessageCircle } from "lucide-react";
import { quoteThreadRepo } from "@/lib/repos/quoteThread";
import { keys } from "@/lib/queryKeys";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

/** Questions from the customer about this quote, and the office's replies — one thread. */
export function QuoteThread({ quoteId, me }: { quoteId: string; me?: string | null }) {
  const qc = useQueryClient();
  const key = [keys.quotes, quoteId, "thread"];
  const { data = [] } = useQuery({ queryKey: key, queryFn: () => quoteThreadRepo.list(quoteId) });
  const [text, setText] = useState("");
  const unread = data.filter((m) => m.direction === "in" && !m.read_at).length;
  useEffect(() => { if (unread) void quoteThreadRepo.markRead(quoteId); }, [unread, quoteId]);
  async function send() {
    if (!text.trim()) return;
    try { await quoteThreadRepo.reply(quoteId, text.trim(), me ?? null); setText(""); await qc.invalidateQueries({ queryKey: key }); toast.success("Reply added — the customer sees it on their quote page"); }
    catch (e) { toast.error(e); }
  }
  return (
    <section className="no-print rounded-lg border bg-card p-4" aria-label="Customer questions">
      <h2 className="flex items-center gap-2 font-semibold"><MessageCircle className="h-4 w-4 text-primary" />Questions & replies {unread > 0 && <span className="rounded-full bg-primary px-2 text-xs text-primary-foreground">{unread} new</span>}</h2>
      {data.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No questions yet. Customers can ask about this quote from their quote link; you reply here.</p> : (
        <ol className="mt-3 space-y-2">
          {data.map((m) => (
            <li key={m.id} className={cn("max-w-[85%] rounded-lg px-3 py-2 text-sm", m.direction === "in" ? "bg-muted" : "ml-auto bg-primary/10")}>
              <div className="whitespace-pre-wrap break-words">{m.body}</div>
              <div className="mt-1 text-[11px] text-muted-foreground">{m.direction === "in" ? "Customer" : m.author_name ?? "You"} · {m.channel} · {format(new Date(m.created_at), "d MMM h:mm a")}</div>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Textarea rows={2} placeholder="Write a reply…" value={text} onChange={(e) => setText(e.target.value)} className="flex-1" />
        <Button className="sm:self-end" disabled={!text.trim()} onClick={send}>Reply</Button>
      </div>
    </section>
  );
}
