import { accountRepo } from "@/lib/repos/account";
import { keys } from "@/lib/queryKeys";
import { StaffCompliance } from "@/components/StaffCompliance";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@/compat/server-fn";
import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMe } from "@/lib/auth";
import { NAV_ITEMS } from "@/lib/nav";
import type { TablesUpdate } from "@mrtrady/domain/database.types";
import { connectionsReady, testPush } from "@/lib/connections.functions";
import { disablePush, enablePush, pushSupported } from "@/lib/push";
import { deleteMyAccount } from "@/lib/account.functions";

export const Route = createFileRoute("/_authenticated/preferences")({
  head: () => ({ meta: [{ title: "My preferences — Mr Trady" }, { name: "description", content: "Your profile, alerts, start page and availability." }] }),
  component: Preferences,
});

export const ALERTS: [string, string][] = [["job_assigned", "A job is assigned to me"], ["job_changed", "A job I'm on changes"], ["booking_request", "New booking request"], ["quote_response", "Quote accepted or declined"], ["payment", "Payment received"], ["message", "New text from a client"], ["timesheet", "Timesheet to approve"], ["feedback", "Customer feedback"]];
type Notify = Record<string, { email?: boolean; sms?: boolean; push?: boolean }>;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function Preferences() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const ready = useServerFn(connectionsReady);
  const test = useServerFn(testPush);
  const { data: cfg } = useQuery({ queryKey: [keys.connReady], queryFn: () => ready() });
  const { data: profile } = useQuery({ queryKey: [keys.myProfile], enabled: !!me, queryFn: async () => (await accountRepo.myProfile(me!.id)).data });
  const { data: prefs } = useQuery({ queryKey: [keys.prefs], enabled: !!me, queryFn: async () => (await accountRepo.myPrefs(me!.id)).data });
  const [subscribed, setSubscribed] = useState(false);
  useEffect(() => { if (pushSupported()) navigator.serviceWorker.getRegistration().then((r) => r?.pushManager.getSubscription()).then((s) => setSubscribed(!!s)); }, []);
  if (!me) return null;
  const notify = (prefs?.notify ?? {}) as Notify;
  const avail = (prefs?.availability ?? {}) as { days?: number[]; start?: string; end?: string };
  const savePrefs = async (patch: Record<string, unknown>) => {
    const { error } = await accountRepo.savePrefs(me.id, patch);
    if (error) toast.error(error.message); else toast.success("Saved");
    qc.invalidateQueries({ queryKey: [keys.prefs] });
  };
  const saveProfile = async (patch: TablesUpdate<"profiles">) => { const { error } = await accountRepo.updateProfile(me.id, patch); if (error) toast.error(error.message); else toast.success("Saved"); qc.invalidateQueries({ queryKey: [keys.myProfile] }); qc.invalidateQueries({ queryKey: [keys.me] }); };
  const setAlert = (k: string, ch: "email" | "sms" | "push", v: boolean) => savePrefs({ notify: { ...notify, [k]: { email: true, sms: false, push: true, ...notify[k], [ch]: v } } });
  const on = (k: string, ch: "email" | "sms" | "push") => notify[k]?.[ch] ?? (ch !== "sms");

  return (
    <>
      <PageHeader title="My preferences" subtitle="These settings are just for you." />
      {me?.id && <div className="px-6 pt-6"><section className="rounded-lg border bg-card p-5"><StaffCompliance userId={me.id} canEditMedical /></section></div>}
      <div className="grid gap-6 p-6 lg:grid-cols-2">
        <div className="space-y-3 rounded-lg border bg-card p-5">
          <h3 className="font-semibold">Profile</h3>
          {profile && <>
            <label className="block space-y-1 text-sm">Name<Input defaultValue={profile.full_name ?? ""} onBlur={(e) => saveProfile({ full_name: e.target.value })} /></label>
            <label className="block space-y-1 text-sm">Mobile<Input defaultValue={profile.phone ?? ""} onBlur={(e) => saveProfile({ phone: e.target.value })} /></label>
            <label className="flex items-center gap-2 text-sm">My colour on the schedule <input type="color" defaultValue={profile.color ?? "#E8590C"} onBlur={(e) => saveProfile({ color: e.target.value })} /></label>
          </>}
          <h3 className="pt-2 font-semibold">Start page & look</h3>
          <label className="block space-y-1 text-sm">Open this page when I sign in
            <select className="h-9 w-full rounded-md border bg-background px-2" value={prefs?.landing ?? ""} onChange={(e) => savePrefs({ landing: e.target.value || null })}>
              <option value="">Default</option>
              {NAV_ITEMS.filter((n) => me.isOffice || ["/my-day", "/timesheets", "/routes", "/catalog"].includes(n.to)).map((n) => <option key={n.to} value={n.to}>{n.label}</option>)}
            </select>
          </label>
          <div className="flex gap-2 text-sm">{["system", "light", "dark"].map((t) => <Button key={t} size="sm" variant={(prefs?.theme ?? "system") === t ? "default" : "outline"} onClick={() => { savePrefs({ theme: t }); localStorage.setItem("mt_theme", t === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : t); document.documentElement.classList.toggle("dark", t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches)); }}>{t[0]!.toUpperCase() + t.slice(1)}</Button>)}</div>
          <h3 className="pt-2 font-semibold">When I'm available</h3>
          <div className="flex flex-wrap gap-2 text-sm">{DAYS.map((d, i) => { const days = avail.days ?? [1, 2, 3, 4, 5]; return <label key={d} className="flex items-center gap-1"><input type="checkbox" checked={days.includes(i)} onChange={() => savePrefs({ availability: { ...avail, days: days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort() } })} />{d}</label>; })}</div>
          <div className="flex items-center gap-2 text-sm"><Input type="time" aria-label="From" defaultValue={avail.start ?? "07:00"} onBlur={(e) => savePrefs({ availability: { ...avail, start: e.target.value } })} className="w-32" /> to <Input type="time" aria-label="Until" defaultValue={avail.end ?? "16:00"} onBlur={(e) => savePrefs({ availability: { ...avail, end: e.target.value } })} className="w-32" /></div>
        </div>
        <div className="space-y-3 rounded-lg border bg-card p-5">
          <h3 className="font-semibold">Phone & desktop notifications</h3>
          {!cfg?.push ? <p className="text-sm text-muted-foreground">Not available yet.</p> : subscribed ? (
            <div className="flex flex-wrap gap-2"><span className="text-sm text-success">On for this device.</span><Button size="sm" variant="outline" onClick={async () => { try { const r = await test(); toast.success(r.sent ? "Test sent — check your notifications" : "No devices registered"); } catch (e) { toast.error((e as Error).message); } }}>Send a test</Button><Button size="sm" variant="ghost" onClick={async () => { await disablePush(); setSubscribed(false); }}>Turn off</Button></div>
          ) : (
            <Button size="sm" onClick={async () => { try { await enablePush(cfg.vapidPublicKey!, me.id); setSubscribed(true); toast.success("Notifications on for this device"); } catch (e) { toast.error((e as Error).message); } }}>Turn on for this device</Button>
          )}
          <p className="text-xs text-muted-foreground">On iPhone, first tap Share → Add to Home Screen, then open Mr Trady from the icon.</p>
          <h3 className="pt-2 font-semibold">What I'm told about</h3>
          <table className="stack-table w-full text-sm"><thead className="text-left text-xs uppercase text-muted-foreground"><tr><th className="py-1">Event</th><th>Email</th><th>Text</th><th>Phone alert</th></tr></thead>
            <tbody className="divide-y">{ALERTS.filter(([k]) => me.isOffice || ["job_assigned", "job_changed"].includes(k)).map(([k, l]) => (
              <tr key={k}><td className="py-1.5">{l}</td>{(["email", "sms", "push"] as const).map((ch) => <td key={ch}><input type="checkbox" aria-label={`${l} ${ch}`} checked={on(k, ch)} onChange={(e) => setAlert(k, ch, e.target.checked)} /></td>)}</tr>
            ))}</tbody></table>
        </div>
      </div>
      <DeleteAccount />
    </>
  );
}

function DeleteAccount() {
  const del = useServerFn(deleteMyAccount);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="mx-6 mb-10 max-w-2xl space-y-3 rounded-lg border border-destructive/40 bg-card p-5">
      <h3 className="font-semibold text-destructive">Delete my account</h3>
      <p className="text-sm text-muted-foreground">This removes your login for good. Business records you created stay with the business. If you are the only owner of a business, make someone else an owner first.</p>
      <div className="flex flex-wrap gap-2">
        <Input className="max-w-40" placeholder="Type DELETE" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-label="Type DELETE to confirm" />
        <Button variant="destructive" disabled={confirm !== "DELETE" || busy} onClick={async () => {
          setBusy(true);
          try { await del({ data: { confirm } }); await accountRepo.signOut(); window.location.href = "/"; }
          catch (e) { toast.error((e as Error).message); setBusy(false); }
        }}>Delete my account</Button>
      </div>
    </div>
  );
}
