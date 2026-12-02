import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/lib/toast";
import { fieldPlusRepo } from "@/lib/repos/fieldPlus";
import { keys } from "@/lib/queryKeys";
import { licenceState } from "@/lib/compliance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const KINDS = ["Pest management licence", "Electrical licence", "Plumbing licence", "Gas fitting licence", "White Card", "Working at heights", "Working with children", "First aid", "Driver licence", "Other"];
const STATES = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT", "NZ"];
const BADGE = { ok: "bg-success/20", due: "bg-warning/30", expired: "bg-destructive/20 text-destructive", none: "bg-muted" } as const;

/** Licences (with expiry colours) and the emergency medical card for one staff member. */
export function StaffCompliance({ userId, canEditMedical }: { userId: string; canEditMedical: boolean }) {
  const qc = useQueryClient();
  const lKey = [keys.licences, userId];
  const mKey = [keys.licences, "medical", userId];
  const { data: lic = [] } = useQuery({ queryKey: lKey, queryFn: () => fieldPlusRepo.licences(userId) });
  const { data: med } = useQuery({ queryKey: mKey, queryFn: () => fieldPlusRepo.medicalCard(userId) });
  const [n, setN] = useState({ kind: KINDS[0]!, licence_no: "", state: "NSW", expires_on: "" });
  const refresh = () => { qc.invalidateQueries({ queryKey: lKey }); qc.invalidateQueries({ queryKey: [keys.licenceAlerts] }); };

  async function add() {
    try { await fieldPlusRepo.saveLicence({ user_id: userId, kind: n.kind, licence_no: n.licence_no || null, state: n.state, expires_on: n.expires_on || null }); setN({ ...n, licence_no: "", expires_on: "" }); refresh(); toast.success("Licence added"); }
    catch (e) { toast.error(e); }
  }
  async function saveMed(k: string, v: string) {
    try { await fieldPlusRepo.saveMedicalCard({ user_id: userId, ...(med ?? {}), [k]: v || null } as never); qc.invalidateQueries({ queryKey: mKey }); }
    catch (e) { toast.error(e); }
  }
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <h4 className="font-semibold">Licences & tickets</h4>
        {lic.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
        {lic.map((l) => { const st = licenceState(l.expires_on); return (
          <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm">
            <div><b>{l.kind}</b> {l.licence_no && `#${l.licence_no}`} {l.state && <span className="text-muted-foreground">({l.state})</span>}</div>
            <div className="flex items-center gap-2">
              <span className={`rounded px-2 py-0.5 text-xs ${BADGE[st]}`}>{st === "none" ? "No expiry" : st === "expired" ? `Expired ${l.expires_on}` : `Expires ${l.expires_on}`}</span>
              <Input type="date" aria-label="Renewed expiry" className="h-8 w-36" defaultValue={l.expires_on ?? ""} onBlur={async (e) => { if (e.target.value !== (l.expires_on ?? "")) { await fieldPlusRepo.updateLicence(l.id, { expires_on: e.target.value || null }); refresh(); } }} />
              <button className="text-xs text-destructive" onClick={async () => { await fieldPlusRepo.deleteLicence(l.id); refresh(); }}>Remove</button>
            </div>
          </div>); })}
        <div className="grid gap-2 sm:grid-cols-5">
          <select aria-label="Licence type" className="h-10 rounded-md border bg-background px-2 text-sm sm:col-span-2" value={n.kind} onChange={(e) => setN({ ...n, kind: e.target.value })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
          <Input aria-label="Licence number" placeholder="Number" value={n.licence_no} onChange={(e) => setN({ ...n, licence_no: e.target.value })} />
          <select aria-label="State" className="h-10 rounded-md border bg-background px-2 text-sm" value={n.state} onChange={(e) => setN({ ...n, state: e.target.value })}>{STATES.map((k) => <option key={k}>{k}</option>)}</select>
          <Input aria-label="Expiry date" type="date" value={n.expires_on} onChange={(e) => setN({ ...n, expires_on: e.target.value })} />
        </div>
        <Button size="sm" onClick={add}>Add licence</Button>
      </div>
      <div className="space-y-2">
        <h4 className="font-semibold">Emergency medical card</h4>
        <p className="text-xs text-muted-foreground">Seen only by you and the office, for emergencies on site.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {([["emergency_name", "Emergency contact"], ["emergency_phone", "Emergency phone"], ["blood_group", "Blood group"], ["allergies", "Allergies"], ["conditions", "Medical conditions"], ["medications", "Medications"], ["doctor", "Doctor"]] as const).map(([k, l]) => (
            <div key={`${k}-${med?.id ?? "new"}`} className="space-y-1"><Label>{l}</Label><Input disabled={!canEditMedical} defaultValue={(med?.[k] as string | null) ?? ""} onBlur={(e) => e.target.value !== ((med?.[k] as string | null) ?? "") && saveMed(k, e.target.value)} /></div>
          ))}
        </div>
      </div>
    </div>
  );
}
