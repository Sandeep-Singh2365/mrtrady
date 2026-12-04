import { SendButton } from "@/components/SendDocument";
import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { staffRepo } from "@/lib/repos/settingsAdmin";
import { rows } from "@/lib/repos/rows";
import type { TablesUpdate } from "@mrtrady/domain/database.types";
import { PageHeader } from "@/components/AppShell";
import { useOrg, useStaff } from "@/lib/data";
import { useMe } from "@/lib/auth";
import { can, seatLimit } from "@mrtrady/domain/saas";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useCustomRoles } from "@/components/CustomRoles";
import { StaffCompliance } from "@/components/StaffCompliance";
import { Modal } from "@/components/Modal";

export const Route = createFileRoute("/_authenticated/staff")({
  head: () => ({ meta: [{ title: "Staff — Mr Trady" }] }),
  component: Staff,
});

function Staff() {
  const [compliance, setCompliance] = useState<{ id: string; name: string } | null>(null);
  const { data: staff = [] } = useStaff();
  const { data: me } = useMe();
  const { data: o } = useOrg();
  const qc = useQueryClient();
  const refresh = () => { qc.invalidateQueries({ queryKey: [keys.staff] }); qc.invalidateQueries({ queryKey: [keys.org] }); };
  const { data: perms = [] } = useQuery({ queryKey: [keys.staffPerms], queryFn: async () => (await staffRepo.permissions()).data ?? [] });
  const { data: invites = [] } = useQuery({
    queryKey: [keys.invites, me?.orgId],
    enabled: !!me?.orgId,
    queryFn: async () => (await staffRepo.pendingInvites(me!.orgId!)).data ?? [],
  });
  const [email, setEmail] = useState("");
  const [invRole, setInvRole] = useState<string>("staff");
  const { data: customRoles = [] } = useCustomRoles();
  const baseFor = (v: string) => { const c = customRoles.find((r) => r.id === v); return c ? { role: c.base_role as "staff" | "office", custom_role_id: c.id } : { role: v as "staff" | "office" | "admin", custom_role_id: null }; };
  const plan = o?.plans.find((p) => p.id === o?.sub?.plan_id);
  const limit = seatLimit(plan, o?.sub?.extra_seats ?? 0, o?.org?.comped);
  const admin = can.manageStaff(me?.role ?? null);

  async function setPerm(userId: string, k: "see_pricing" | "finance" | "scheduling", v: boolean) {
    const cur = perms.find((p) => p.user_id === userId) ?? { user_id: userId, see_pricing: false, finance: false, scheduling: false };
    const { error } = await rows("staff_permissions").upsert({ ...cur, [k]: v });
    if (error) toast.error(error.message);
    qc.invalidateQueries({ queryKey: [keys.staffPerms] });
  }
  async function setRole(userId: string, role: "admin" | "office" | "staff" | "owner", custom_role_id: string | null = null) {
    const { error } = await staffRepo.setMemberRole(me!.orgId!, userId, { role, custom_role_id });
    if (error) { toast.error(error.message); return; }
    toast.success("Role updated");
    refresh();
  }
  async function remove(userId: string) {
    if (!confirm("Remove this person from your business? They keep their login but lose access.")) return;
    const { error } = await staffRepo.removeMember(me!.orgId!, userId);
    if (error) toast.error(error.message); else { toast.success("Removed"); refresh(); }
  }
  async function upd(id: string, p: TablesUpdate<"profiles">) {
    const { error } = await rows("profiles").update(id, p);
    if (error) toast.error(error.message);
    refresh();
  }
  async function invite(e: React.FormEvent) {
    e.preventDefault();
    const b = baseFor(invRole);
    if (!can.inviteRole(me?.role ?? null, b.role)) { toast.error("You can't invite that role"); return; }
    const { data, error } = await staffRepo.invite({ org_id: me!.orgId!, email: email.trim().toLowerCase(), role: b.role, custom_role_id: b.custom_role_id, invited_by: me!.id });
    if (error) { toast.error(error.message); return; }
    const link = `${window.location.origin}/auth?invite=${data.token}`;
    await navigator.clipboard?.writeText(link).catch(() => {});
    toast.success("Invite link copied — send it to them by email or text");
    setEmail("");
    qc.invalidateQueries({ queryKey: [keys.invites] });
  }
  const inviteLink = (t: string) => `${window.location.origin}/auth?invite=${t}`;

  return (
    <>
      <PageHeader title="Staff" subtitle={`${o?.seats ?? staff.length} of ${limit >= 9999 ? "unlimited" : limit} user seats used`} />
      <div className="space-y-6 p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <form onSubmit={invite} className="space-y-3 rounded-lg border bg-card p-5">
            <h3 className="font-semibold">Invite someone</h3>
            <div className="flex flex-wrap gap-2">
              <Input type="email" required placeholder="their@email.com" value={email} onChange={(e) => setEmail(e.target.value)} className="flex-1" />
              <select aria-label="Role" className="h-9 rounded-md border bg-background px-2 text-sm" value={invRole} onChange={(e) => setInvRole(e.target.value)}>
                <option value="staff">Field staff</option><option value="office">Office</option>{admin && <option value="admin">Admin</option>}
                {customRoles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <Button disabled={!me?.isOffice}>Invite</Button>
            </div>
            {invites.length > 0 && (
              <ul className="divide-y text-sm">
                {invites.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2 py-2">
                    <span>{i.email} <span className="text-xs capitalize text-muted-foreground">· {i.role}</span></span>
                    <span className="flex gap-2">
                      <button type="button" className="text-xs text-primary" onClick={() => { navigator.clipboard?.writeText(inviteLink(i.token)); toast.success("Link copied"); }}>Copy link</button>
                      <SendButton size="sm" variant="outline" label="Send" target={{ kind: "invite", path: `/auth?invite=${i.token}`, client: { name: null, email: i.email }, businessName: me?.orgName }} />
                      <button type="button" className="text-xs text-destructive" onClick={async () => { await rows("invitations").remove(i.id); qc.invalidateQueries({ queryKey: [keys.invites] }); }}>Cancel</button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </form>
          <div className="space-y-2 rounded-lg border bg-card p-5">
            <h3 className="font-semibold">Join code</h3>
            <p className="text-sm text-muted-foreground">Staff can sign up and type this code to join as field staff. Change it if it gets shared too widely.</p>
            <div className="flex items-center gap-3">
              <code className="rounded bg-muted px-3 py-2 font-mono text-lg tracking-widest">{o?.org?.join_code}</code>
              {admin && <Button variant="outline" size="sm" onClick={async () => { const code = Math.random().toString(36).slice(2, 10).toUpperCase(); const { error } = await rows("organizations").update(me!.orgId!, { join_code: code }); if (error) toast.error(error.message); refresh(); }}>New code</Button>}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="stack-table w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr><th className="px-4 py-2">Colour</th><th className="px-4 py-2">Name</th><th className="px-4 py-2">Email</th><th className="px-4 py-2">Phone</th><th className="px-4 py-2">Role</th><th className="px-4 py-2" title="Which app view this person gets">Mode</th><th className="px-4 py-2">Active</th><th className="px-4 py-2" title="Field staff only">Sees prices</th><th /></tr>
            </thead>
            <tbody className="divide-y">
              {staff.map((s) => {
                const role = s.roles[0] ?? "staff";
                const locked = !admin || s.id === me?.id || (role === "owner" && !me?.isOwner);
                return (
                  <tr key={s.id}>
                    <td className="px-4 py-2"><input type="color" aria-label="Calendar colour" disabled={!admin} defaultValue={s.color} onBlur={(e) => upd(s.id, { color: e.target.value })} className="h-8 w-10 cursor-pointer rounded border" /></td>
                    <td className="px-4 py-2"><Input disabled={!admin} defaultValue={s.full_name} onBlur={(e) => upd(s.id, { full_name: e.target.value })} /></td>
                    <td className="px-4 py-2 text-muted-foreground">{s.email}</td>
                    <td className="px-4 py-2"><Input disabled={!admin} defaultValue={s.phone ?? ""} onBlur={(e) => upd(s.id, { phone: e.target.value })} /></td>
                    <td className="px-4 py-2">
                      <select disabled={locked} className="h-9 rounded-md border bg-background px-2 text-sm" value={s.subcontractor ? "sub" : s.custom_role_id ?? role} onChange={async (e) => { const v = e.target.value; const c = customRoles.find((r) => r.id === v); if (c) await setRole(s.id, c.base_role as "staff", c.id); else await setRole(s.id, v === "sub" ? "staff" : (v as "admin")); await upd(s.id, { subcontractor: v === "sub" }); if (v === "sub") await setPerm(s.id, "see_pricing", false); }}>
                        {me?.isOwner && <option value="owner">Owner</option>}
                        {!me?.isOwner && role === "owner" && <option value="owner">Owner</option>}
                        <option value="admin">Admin</option><option value="office">Office</option><option value="staff">Field staff</option><option value="sub">Subcontractor</option>
                        {customRoles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-2">
                      <select aria-label="App mode" disabled={locked} className="h-9 rounded-md border bg-background px-2 text-sm" value={(s as { work_mode?: string | null }).work_mode ?? ""}
                        onChange={async (e) => { const v = e.target.value as "office" | "field" | "both" | ""; const { error } = await staffRepo.setWorkMode(me!.orgId!, s.id, v || null); if (error) toast.error(error.message); else { toast.success("Mode updated"); refresh(); } }}>
                        <option value="">Default for role</option><option value="both">Office + Field</option><option value="office">Office only</option><option value="field">Field only</option>
                      </select>
                    </td>
                    <td className="px-4 py-2"><Switch disabled={!admin} checked={s.active} onCheckedChange={(v) => upd(s.id, { active: v })} /></td>
                    <td className="px-4 py-2">{role === "staff" ? <Switch aria-label="Sees prices" disabled={!admin} checked={!!perms.find((p) => p.user_id === s.id)?.see_pricing} onCheckedChange={(v) => setPerm(s.id, "see_pricing", v)} /> : <span className="text-xs text-muted-foreground">Always</span>}</td>
                    <td className="px-4 py-2"><div className="flex gap-2"><button className="text-xs text-primary" onClick={() => setCompliance({ id: s.id, name: s.full_name })}>Licences</button>{!locked && <button className="text-xs text-destructive" onClick={() => remove(s.id)}>Remove</button>}</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <Modal open={!!compliance} onClose={() => setCompliance(null)} title={`${compliance?.name ?? ""} — licences & medical`}>{compliance && <div className="max-h-[70vh] overflow-y-auto"><StaffCompliance userId={compliance.id} canEditMedical={compliance.id === me?.id} /></div>}</Modal>
    </>
  );
}
