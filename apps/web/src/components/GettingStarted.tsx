import { useEffect, useState } from "react";
import { Link } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Circle, X } from "lucide-react";
import { complianceRepo } from "@/lib/repos/compliance";
import { keys } from "@/lib/queryKeys";
import { licenceState } from "@/lib/compliance";
import { useStaff } from "@/lib/data";

/** Jobber-style setup checklist: brings owners back to the step they skipped until everything is done. */
export function GettingStarted({ orgId }: { orgId: string | null | undefined }) {
  const [hidden, setHidden] = useState(true);
  const k = `mt-setup-hidden-${orgId}`;
  useEffect(() => setHidden(localStorage.getItem(k) === "1"), [k]);
  const { data } = useQuery({ queryKey: [keys.licenceAlerts, "setup", orgId], queryFn: complianceRepo.setupProgress, enabled: !!orgId && !hidden });
  if (hidden || !data) return null;
  const steps = [
    { done: data.business, label: "Add your ABN, phone and address", to: "/settings", search: undefined },
    { done: data.logo, label: "Upload your logo", to: "/settings", search: undefined },
    { done: data.payments, label: "Add your bank details (BSB & account)", to: "/settings", search: undefined },
    { done: data.items > 0, label: "Add your hourly rate & prices", to: "/items", search: undefined },
    { done: data.clients > 0, label: "Add your first client", to: "/clients", search: { new: true } },
    { done: data.jobs > 0, label: "Create your first job", to: "/jobs", search: { new: true } },
    { done: data.staff > 1, label: "Invite your team", to: "/staff", search: undefined },
    { done: data.invoices > 0, label: "Send your first invoice", to: "/invoices", search: undefined },
  ] as const;
  const left = steps.filter((s) => !s.done).length;
  if (!left) return null;
  return (
    <section className="rounded-lg border bg-card p-5">
      <div className="flex items-start justify-between"><div><h2 className="font-semibold">Finish setting up</h2><p className="text-sm text-muted-foreground">{steps.length - left} of {steps.length} done</p></div>
        <button aria-label="Hide setup checklist" className="text-muted-foreground" onClick={() => { localStorage.setItem(k, "1"); setHidden(true); }}><X className="h-4 w-4" /></button></div>
      <div className="mt-2 h-2 rounded bg-muted"><div className="h-2 rounded bg-primary" style={{ width: `${((steps.length - left) / steps.length) * 100}%` }} /></div>
      <ul className="mt-3 grid gap-1 sm:grid-cols-2">
        {steps.map((s) => <li key={s.label}><Link to={s.to} search={s.search as never} className="flex items-center gap-2 rounded px-2 py-2 text-sm hover:bg-accent">{s.done ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Circle className="h-4 w-4 text-muted-foreground" />}<span className={s.done ? "text-muted-foreground line-through" : ""}>{s.label}</span></Link></li>)}
      </ul>
    </section>
  );
}

/** Licences expiring within 30 days (or expired). */
export function LicenceAlerts() {
  const { data = [] } = useQuery({ queryKey: [keys.licenceAlerts], queryFn: () => complianceRepo.expiring(30) });
  const { data: staff = [] } = useStaff();
  if (!data.length) return null;
  return (
    <section className="rounded-lg border border-warning bg-card p-5">
      <h2 className="font-semibold">Licences expiring in 30 days</h2>
      <ul className="mt-2 space-y-1 text-sm">
        {data.map((l) => { const st = licenceState(l.expires_on); return (
          <li key={l.id} className="flex justify-between gap-2"><Link to="/staff" className="hover:text-primary">{staff.find((x) => x.id === l.user_id)?.full_name ?? "Staff"} — {l.kind}</Link>
            <span className={st === "expired" ? "font-semibold text-destructive" : "text-muted-foreground"}>{st === "expired" ? "Expired" : "Due"} {l.expires_on}</span></li>); })}
      </ul>
    </section>
  );
}
