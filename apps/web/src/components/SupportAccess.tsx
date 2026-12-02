import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { toast } from "@/lib/toast";
import { supportRepo } from "@/lib/repos/support";
import { keys } from "@/lib/queryKeys";
import { supportAccessOpen } from "@/lib/compliance";
import { Button } from "@/components/ui/button";

/** Owner control: let Mr Trady support into this business for a limited time (like Jobber/ServiceM8 "grant access"). */
export function SupportAccess() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: [keys.support], queryFn: supportRepo.until });
  const open = supportAccessOpen(data?.until ?? null);
  async function set(h: number) {
    try { await supportRepo.set(h); qc.invalidateQueries({ queryKey: [keys.support] }); toast.success(h ? `Support can help for the next ${h >= 48 ? `${h / 24} days` : `${h} hours`}` : "Support access switched off"); }
    catch (e) { toast.error(e); }
  }
  return (
    <section className="space-y-3 rounded-lg border bg-card p-5">
      <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5 text-primary" /> Support access</h2>
      <p className="text-sm text-muted-foreground">Mr Trady staff can't see your clients, jobs or invoices. If you need help, allow access for a limited time. Every visit is logged in your Activity log and you get an email.</p>
      <p className="text-sm font-medium">{open ? `Allowed until ${new Date(data!.until!).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" })}` : "Not allowed"}</p>
      {data?.isOwner ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => set(24)}>Allow 24 hours</Button>
          <Button size="sm" variant="outline" onClick={() => set(72)}>Allow 3 days</Button>
          <Button size="sm" variant="outline" onClick={() => set(168)}>Allow 7 days</Button>
          {open && <Button size="sm" variant="destructive" onClick={() => set(0)}>Switch off now</Button>}
        </div>
      ) : <p className="text-xs text-muted-foreground">Only the business owner can change this.</p>}
    </section>
  );
}
