import { keys } from "@/lib/queryKeys";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@/lib/navigation";
import { useQuery, useQueryClient } from "@/lib/query";
import { startOfDay, endOfDay } from "date-fns";
import { toast } from "@/lib/toast";
import { CloudOff, RefreshCw } from "lucide-react";
import { jobDetailRepo } from "@/lib/repos/fieldWork";
import { ARRIVAL_RADIUS_M, distanceM } from "@/lib/phase5";
import { onOutboxChange, onSyncing, replayOutbox, listOutbox, dropOutboxItem, setOutboxIdentity, resolveConflict } from "@/lib/offline";
import { syncStatus } from "@mrtrady/domain/offline-rules";
import { CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { useMe } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Shows offline state and items waiting to sync; sends them when the connection returns. */
export function OfflineBar() {
  const qc = useQueryClient();
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const { data: me } = useMe();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<Awaited<ReturnType<typeof listOutbox>>>([]);
  const [syncing, setSyncingState] = useState(false);
  const [justSynced, setJustSynced] = useState(false);
  const prevPending = useRef(0);
  useEffect(() => onSyncing(setSyncingState), []);
  // Show "All changes synced" briefly when the waiting list empties.
  useEffect(() => {
    if (prevPending.current > 0 && pending === 0 && online) { setJustSynced(true); const t = setTimeout(() => setJustSynced(false), 4000); prevPending.current = 0; return () => clearTimeout(t); }
    prevPending.current = pending;
    return undefined;
  }, [pending, online]);
  async function syncNow() {
    setBusy(true);
    try {
      const n = await replayOutbox();
      if (n) { toast.success(`${n} offline change(s) synced`); qc.invalidateQueries(); }
      setItems(await listOutbox());
    } catch { toast.error("Could not sync saved work. Try again."); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    setOutboxIdentity(me?.id && me.orgId ? { userId: me.id, orgId: me.orgId } : null);
    if (me?.orgId) void syncNow();
    return () => setOutboxIdentity(null);
  }, [me?.id, me?.orgId]);
  useEffect(() => {
    setOnline(navigator.onLine);
    const off = onOutboxChange((n) => { setPending(n); void listOutbox().then(setItems); });
    const sync = async () => { setOnline(navigator.onLine); const n = await replayOutbox(); if (n) { toast.success(`${n} offline change(s) synced`); qc.invalidateQueries(); } };
    const down = () => setOnline(false);
    window.addEventListener("online", sync);
    window.addEventListener("offline", down);
    sync();
    return () => { off(); window.removeEventListener("online", sync); window.removeEventListener("offline", down); };
  }, [qc]);
  const failed = items.filter((i) => i.error).length;
  const status = syncStatus({ online, pending, failed, syncing: syncing && pending > 0 });
  if (status === "synced" && !justSynced) return null;
  if (status === "synced") return (
    <div role="status" className="no-print flex items-center gap-2 border-b bg-success/15 px-4 py-1.5 text-sm"><CheckCircle2 className="h-4 w-4" /> All changes synced</div>
  );
  const msg = {
    offline: `Offline — you can keep working${pending ? `; ${pending} change(s) waiting` : ""}`,
    syncing: `Syncing ${pending} change(s)…`,
    problem: `Sync problem — ${failed} change(s) could not be saved`,
    pending: `${pending} change(s) waiting to sync`,
  }[status];
  return (
    <div role="status" aria-live="polite" className={`no-print flex flex-wrap items-center gap-2 border-b px-4 py-1.5 text-sm ${status === "problem" ? "bg-destructive/15" : "bg-warning/25"}`}>
      {status === "syncing" ? <Loader2 className="h-4 w-4 animate-spin" /> : status === "problem" ? <AlertTriangle className="h-4 w-4" /> : <CloudOff className="h-4 w-4" />}
      {msg}
      {pending > 0 && <Button className="ml-auto" size="sm" variant="outline" onClick={() => setOpen(true)}>Review saved work</Button>}
      {online && pending > 0 && <Button size="sm" variant="outline" disabled={busy} onClick={syncNow}><RefreshCw className="h-3 w-3" /> Sync now</Button>}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg"><DialogHeader><DialogTitle>Saved offline work</DialogTitle></DialogHeader>
          <div className="max-h-96 space-y-3 overflow-y-auto">
            {items.map((item) => <div key={item.id} className="border-b pb-3">
              <div className="flex items-center justify-between gap-2"><span className="capitalize">{item.label}</span><Button size="sm" variant="ghost" onClick={async () => { if (confirm("Discard this saved change? This cannot be undone.")) { await dropOutboxItem(item.id); setItems(await listOutbox()); } }}>Discard</Button></div>
              <p className="text-xs text-muted-foreground">{item.createdAt ? new Date(item.createdAt).toLocaleString() : "Waiting"}</p>
              {item.error && <p role="alert" className="mt-1 text-sm text-destructive">{item.error}</p>}
              {item.conflict && <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" disabled={!online || busy} onClick={async () => { await resolveConflict(item.id, "mine"); setItems(await listOutbox()); qc.invalidateQueries(); }}>Keep my version</Button><Button size="sm" variant="outline" onClick={async () => { await resolveConflict(item.id, "theirs"); setItems(await listOutbox()); qc.invalidateQueries(); }}>Keep theirs</Button></div>}
            </div>)}
            {!items.length && <p className="text-sm text-muted-foreground">All saved work has synced.</p>}
          </div>
          <Button disabled={!online || busy || !items.length} onClick={syncNow}><RefreshCw className="h-4 w-4" /> Retry saved work</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** While the app is open: "You've arrived — check in?" near a job site, "Leaving — check out?" when moving away. */
export function ArrivalWatcher({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const prompted = useRef(new Set<string>());
  const { data: jobs = [] } = useQuery({
    queryKey: [keys.arrivalJobs, userId],
    refetchInterval: 5 * 60000,
    queryFn: async () => {
      const now = new Date();
      const { data } = await jobDetailRepo.todayForUser(userId, startOfDay(now).toISOString(), endOfDay(now).toISOString());
      return (data ?? []).filter((j) => j.client_sites?.lat != null);
    },
  });
  const jobsRef = useRef(jobs);
  jobsRef.current = jobs;

  useEffect(() => {
    if (!("geolocation" in navigator) || !jobs.length) return;
    const id = navigator.geolocation.watchPosition((pos) => {
      const me = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      for (const j of jobsRef.current) {
        const site = j.client_sites;
        if (site?.lat == null || site.lng == null) continue;
        const d = distanceM(me, { lat: site.lat, lng: site.lng });
        const open = j.job_time_entries.find((t) => t.user_id === userId && !t.ended_at);
        if (!open && d <= ARRIVAL_RADIUS_M && !prompted.current.has(`in-${j.id}`)) {
          prompted.current.add(`in-${j.id}`);
          toast(`You've arrived at #${j.job_no} ${j.title}`, { description: "Check in?", duration: 30000, action: { label: "Check in", onClick: () => navigate({ to: "/jobs/$id", params: { id: j.id } }) } });
        }
        if (open && d > ARRIVAL_RADIUS_M * 3 && !prompted.current.has(`out-${open.id}`)) {
          prompted.current.add(`out-${open.id}`);
          toast(`Leaving #${j.job_no} ${j.title}`, { description: "Check out?", duration: 30000, action: { label: "Check out", onClick: async () => {
            await jobDetailRepo.endTimeEntry(open.id);
            await jobDetailRepo.log({ job_id: j.id, message: "Checked out (left site)" });
            qc.invalidateQueries(); toast.success("Checked out");
          } } });
        }
      }
    }, () => {}, { enableHighAccuracy: true, maximumAge: 30000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [jobs.length, userId, navigate, qc]);
  return null;
}
