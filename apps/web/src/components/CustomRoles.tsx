import { keys } from "@/lib/queryKeys";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { accessRepo } from "@/lib/repos/access";
import { workflows } from "@/lib/repos/workflows";
import { useMe } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const useCustomRoles = () => {
  const { data: me } = useMe();
  return useQuery({
    queryKey: [keys.customRoles, me?.orgId],
    enabled: !!me?.orgId,
    queryFn: accessRepo.customRoles,
  });
};

/** Owners and admins create, rename, copy and delete their own staff roles. */
export function CustomRolesManager() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data: roles = [] } = useCustomRoles();
  const [name, setName] = useState("");
  const [base, setBase] = useState<"staff" | "office">("staff");
  const refresh = () => { qc.invalidateQueries({ queryKey: [keys.customRoles] }); qc.invalidateQueries({ queryKey: [keys.permAdmin] }); qc.invalidateQueries({ queryKey: [keys.perms] }); };
  const canEdit = me?.isAdmin;

  async function add(fromId?: string) {
    const src = fromId ? roles.find((r) => r.id === fromId) : null;
    const n = src ? `${src.name} copy` : name.trim();
    if (!n) return;
    try { await workflows.cloneCustomRole(src?.id ?? null, n, (src?.base_role ?? base) as "staff" | "office"); setName(""); toast.success("Role created — tick its rights below"); refresh(); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function rename(id: string, v: string) {
    if (!v.trim()) return;
    try { await accessRepo.rename(id, v.trim()); toast.success("Renamed"); refresh(); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function remove(id: string) {
    if (!confirm("Delete this role? People with it go back to their basic role (office or field staff).")) return;
    try { await workflows.deleteCustomRole(id); toast.success("Role deleted"); refresh(); }
    catch (e) { toast.error((e as Error).message); }
  }

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <div>
        <h3 className="font-semibold">Your own roles</h3>
        <p className="text-xs text-muted-foreground">Make roles like Apprentice, Estimator or Leading hand. Each starts from Office or Field staff rights, then you tick exactly what it can do in the table below. Assign roles on the Staff page.</p>
      </div>
      <ul className="divide-y text-sm">
        {roles.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-2 py-2">
            <Input disabled={!canEdit} defaultValue={r.name} aria-label="Role name" className="h-8 max-w-xs" onBlur={(e) => e.target.value !== r.name && rename(r.id, e.target.value)} />
            <span className="text-xs text-muted-foreground">based on {r.base_role === "office" ? "Office" : "Field staff"}</span>
            {canEdit && <span className="ml-auto flex gap-3 text-xs"><button className="text-primary" onClick={() => add(r.id)}>Copy</button><button className="text-destructive" onClick={() => remove(r.id)}>Delete</button></span>}
          </li>
        ))}
        {roles.length === 0 && <li className="py-2 text-muted-foreground">No custom roles yet.</li>}
      </ul>
      {canEdit && (
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <Input placeholder="New role name, e.g. Apprentice" value={name} onChange={(e) => setName(e.target.value)} className="h-9 max-w-xs" />
          <select aria-label="Starts from" className="h-9 rounded-md border bg-background px-2 text-sm" value={base} onChange={(e) => setBase(e.target.value as "staff")}>
            <option value="staff">Starts from Field staff</option><option value="office">Starts from Office</option>
          </select>
          <Button size="sm" type="submit">Add role</Button>
        </form>
      )}
    </div>
  );
}
