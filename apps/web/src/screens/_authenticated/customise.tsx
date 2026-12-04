import { keys } from "@/lib/queryKeys";
import { fieldPlusRepo } from "@/lib/repos/fieldPlus";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { ArrowDown, ArrowUp } from "lucide-react";
import { customiseRepo } from "@/lib/repos/settingsAdmin";
import { rows } from "@/lib/repos/rows";
import { PageHeader } from "@/components/AppShell";
import { Del } from "@/components/Kit";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/lib/auth";
import { useSettings, useStaff } from "@/lib/data";
import { PERMS, defaultAllowed, type PermRole } from "@/lib/permissions";
import { CustomRolesManager, useCustomRoles } from "@/components/CustomRoles";
import { CUSTOM_FIELD_ENTITIES } from "@/components/CustomFields";
import { useFeatures } from "@/lib/features";
import { NAV_ITEMS } from "@/lib/nav";
import type { TablesUpdate } from "@mrtrady/domain/database.types";

export const Route = createFileRoute("/_authenticated/customise")({
  head: () => ({ meta: [{ title: "Customise — Mr Trady" }, { name: "description", content: "Tailor lists, fields, permissions, templates and menus for your business." }] }),
  component: Customise,
});

const LIST_KINDS: [string, string, string][] = [
  ["job_type", "Job types / categories", "Shown when creating jobs and in reports."],
  ["job_status", "Job status names & colours", "Rename the built-in stages (value must stay the same)."],
  ["lead_source", "Lead sources", "Where clients found you."],
  ["checklist", "Job checklist", "Ticked off by techs on every job."],
  ["service_area", "Service areas", "Suburbs/regions you cover — used on the booking page."],
  ["payment_term", "Payment terms", "Value = days until due."],
  ["leave_type", "Leave types", "Used on timesheets and payroll."],
  ["holiday", "Public holidays", "Value = date (yyyy-mm-dd). Jobs aren't auto-booked on these days."],
  ["expense_category", "Expense categories", "For expenses and bills."],
];
const TABS = ["Lists", "Custom fields", "Permissions", "Templates", "Menu & dashboard", "Hours & booking"] as const;
const TILES: [string, string][] = [["open_jobs", "Open jobs"], ["today", "Today's jobs"], ["outstanding", "Money owed"], ["revenue_month", "Revenue this month"], ["quotes_pending", "Quotes waiting"], ["requests", "New requests"], ["profit", "Profit margin"], ["unscheduled", "Unscheduled jobs"], ["nps", "Customer rating"]];

function Customise() {
  const { data: me } = useMe();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Lists");
  if (!me?.isOffice) return <div className="p-6 text-muted-foreground">Only office staff, admins and owners can customise the business.</div>;
  return (
    <>
      <PageHeader title="Customise" subtitle="Make Mr Trady fit how your business works. Changes apply to everyone in this business." />
      <div className="no-print flex gap-1 overflow-x-auto border-b px-6">
        {TABS.map((t) => <button key={t} onClick={() => setTab(t)} className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${tab === t ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>{t}</button>)}
      </div>
      <div className="space-y-6 p-6">
        {tab === "Lists" && <div className="grid gap-4 lg:grid-cols-2">{LIST_KINDS.map(([k, t, h]) => <ListEditor key={k} kind={k} title={t} hint={h} />)}</div>}
        {tab === "Custom fields" && <FieldsEditor />}
        {tab === "Permissions" && (me.isAdmin ? <PermissionsEditor /> : <p className="text-muted-foreground">Only the owner or an admin can change permissions.</p>)}
        {tab === "Templates" && <TemplatesEditor />}
        {tab === "Menu & dashboard" && <MenuEditor />}
        {tab === "Hours & booking" && <HoursEditor />}
      </div>
    </>
  );
}

function ListEditor({ kind, title, hint }: { kind: string; title: string; hint: string }) {
  const qc = useQueryClient();
  const key = ["org_lists_all", kind];
  const { data = [] } = useQuery({ queryKey: key, queryFn: async () => (await customiseRepo.orgList(kind)).data ?? [] });
  const [label, setLabel] = useState("");
  const [value, setValue] = useState("");
  const done = () => { qc.invalidateQueries({ queryKey: key }); qc.invalidateQueries({ queryKey: [keys.orgLists, kind] }); };
  const move = async (i: number, d: -1 | 1) => {
    const a = data[i], b = data[i + d]; if (!a || !b) return;
    await Promise.all([rows("org_lists").update(a.id, { sort: b.sort }), rows("org_lists").update(b.id, { sort: a.sort })]);
    done();
  };
  const withValue = ["job_status", "payment_term", "holiday"].includes(kind);
  const withColor = ["job_status", "job_type"].includes(kind);
  return (
    <div className="space-y-2 rounded-lg border bg-card p-4">
      <div><h3 className="font-semibold">{title}</h3><p className="text-xs text-muted-foreground">{hint}</p></div>
      <ul className="divide-y text-sm">
        {data.map((r, i) => (
          <li key={r.id} className="flex items-center gap-2 py-1.5">
            {withColor && <input type="color" aria-label="Colour" value={r.color ?? "#888888"} onChange={async (e) => { await rows("org_lists").update(r.id, { color: e.target.value }); done(); }} className="h-6 w-6 rounded" />}
            <input aria-label="Name" defaultValue={r.label} onBlur={async (e) => { if (e.target.value !== r.label) { await rows("org_lists").update(r.id, { label: e.target.value }); done(); } }} className={`flex-1 bg-transparent ${r.active ? "" : "line-through opacity-50"}`} />
            {withValue && <span className="font-mono text-xs text-muted-foreground">{r.value}</span>}
            <button aria-label="Move up" onClick={() => move(i, -1)}><ArrowUp className="h-3.5 w-3.5" /></button>
            <button aria-label="Move down" onClick={() => move(i, 1)}><ArrowDown className="h-3.5 w-3.5" /></button>
            <button className="text-xs text-primary" onClick={async () => { await rows("org_lists").update(r.id, { active: !r.active }); done(); }}>{r.active ? "Hide" : "Show"}</button>
            {kind !== "job_status" && <Del onClick={async () => { if (!confirm(`Remove "${r.label}"?`)) return; await rows("org_lists").remove(r.id); done(); }} />}
          </li>
        ))}
      </ul>
      {kind !== "job_status" && (
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!label.trim()) return; const { error } = await rows("org_lists").insert({ kind, label: label.trim(), value: value || null, sort: (data.at(-1)?.sort ?? 0) + 1 }); if (error) toast.error(error.message); setLabel(""); setValue(""); done(); }}>
          <Input placeholder="Add…" value={label} onChange={(e) => setLabel(e.target.value)} />
          {withValue && <Input placeholder={kind === "holiday" ? "yyyy-mm-dd" : "Value"} value={value} onChange={(e) => setValue(e.target.value)} className="w-32" />}
          <Button type="submit" size="sm">Add</Button>
        </form>
      )}
    </div>
  );
}

function FieldsEditor() {
  const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: [keys.customFieldDefs], queryFn: async () => (await customiseRepo.fieldDefs()).data ?? [] });
  const [f, setF] = useState({ entity: "job", label: "", field_type: "text", options: "" });
  const done = () => qc.invalidateQueries({ queryKey: [keys.customFieldDefs] });
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Extra boxes to fill in on jobs, clients, quotes, invoices, assets, sites, suppliers, projects and staff — e.g. gate code, strata plan, refrigerant type, licence number.</p>
      <form className="flex flex-wrap gap-2 rounded-lg border bg-card p-4" onSubmit={async (e) => {
        e.preventDefault(); if (!f.label.trim()) return;
        const key = f.label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
        const { error } = await rows("custom_field_defs").insert({ entity: f.entity, label: f.label.trim(), key, field_type: f.field_type, options: f.options ? f.options.split(",").map((x) => x.trim()).filter(Boolean) : [], sort: data.length });
        if (error) toast.error(error.message); else setF({ ...f, label: "", options: "" }); done();
      }}>
        <select aria-label="Where" className="h-9 rounded-md border bg-background px-2 text-sm" value={f.entity} onChange={(e) => setF({ ...f, entity: e.target.value })}>{CUSTOM_FIELD_ENTITIES.map((x) => <option key={x} value={x}>{x[0]!.toUpperCase() + x.slice(1)}</option>)}</select>
        <Input placeholder="Field name" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} className="w-48" />
        <select aria-label="Type" className="h-9 rounded-md border bg-background px-2 text-sm" value={f.field_type} onChange={(e) => setF({ ...f, field_type: e.target.value })}>{[["text", "Text"], ["textarea", "Long text"], ["number", "Number"], ["date", "Date"], ["checkbox", "Tick box"], ["select", "Drop-down"], ["phone", "Phone"], ["email", "Email"], ["url", "Web link"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        {f.field_type === "select" && <Input placeholder="Choices, comma separated" value={f.options} onChange={(e) => setF({ ...f, options: e.target.value })} className="w-64" />}
        <Button type="submit">Add field</Button>
      </form>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="stack-table w-full text-sm"><thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-2">On</th><th className="px-4 py-2">Field</th><th className="px-4 py-2">Type</th><th className="px-4 py-2">Required</th><th className="px-4 py-2">On PDF</th><th /></tr></thead>
          <tbody className="divide-y">{data.map((d) => (
            <tr key={d.id}><td className="px-4 py-2 capitalize">{d.entity}</td><td className="px-4 py-2">{d.label}{d.options.length ? <span className="text-xs text-muted-foreground"> ({d.options.join(", ")})</span> : null}</td><td className="px-4 py-2">{d.field_type}</td>
              <td className="px-4 py-2"><input type="checkbox" aria-label="Required" checked={d.required} onChange={async (e) => { await rows("custom_field_defs").update(d.id, { required: e.target.checked }); done(); }} /></td>
              <td className="px-4 py-2"><input type="checkbox" aria-label="Show on PDF" checked={d.show_on_pdf} onChange={async (e) => { await rows("custom_field_defs").update(d.id, { show_on_pdf: e.target.checked }); done(); }} /></td>
              <td className="px-4 py-2"><Del onClick={async () => { if (!confirm("Remove this field? Saved answers stay on records.")) return; await rows("custom_field_defs").remove(d.id); done(); }} /></td></tr>
          ))}</tbody></table>
      </div>
    </div>
  );
}

function PermissionsEditor() {
  const qc = useQueryClient();
  const { data: staff = [] } = useStaff();
  const { data } = useQuery({ queryKey: [keys.permAdmin], queryFn: async () => { const [r, o] = await customiseRepo.permissionAdmin(); return { roles: r.data ?? [], overrides: o.data ?? [] }; } });
  const [person, setPerson] = useState("");
  const { data: custom = [] } = useCustomRoles();
  const { has } = useFeatures();
  const roles: PermRole[] = ["office", "staff", "subcontractor", ...custom.map((c) => `custom:${c.id}` as const)];
  const baseOf = (role: PermRole) => (custom.find((c) => `custom:${c.id}` === role)?.base_role ?? "staff") as "office" | "staff";
  const label = (role: PermRole) => role === "staff" ? "Field staff" : role.startsWith("custom:") ? custom.find((c) => `custom:${c.id}` === role)?.name ?? "Role" : role;
  const val = (role: PermRole, perm: string) => data?.roles.find((r) => r.role === role && r.perm === perm)?.allowed ?? defaultAllowed(role, perm as never, baseOf(role));
  const setRole = async (role: PermRole, perm: string, allowed: boolean) => {
    const ex = data?.roles.find((r) => r.role === role && r.perm === perm);
    const { error } = ex ? await rows("role_permissions").update(ex.id, { allowed }) : await rows("role_permissions").insert({ role, perm, allowed });
    if (error) toast.error(error.message);
    qc.invalidateQueries({ queryKey: [keys.permAdmin] }); qc.invalidateQueries({ queryKey: [keys.perms] });
  };
  const ov = data?.overrides.filter((o) => o.user_id === person) ?? [];
  const setOverride = async (perm: string, v: "" | "yes" | "no") => {
    const ex = ov.find((o) => o.perm === perm);
    if (!v) { if (ex) await rows("member_permission_overrides").remove(ex.id); }
    else if (ex) await rows("member_permission_overrides").update(ex.id, { allowed: v === "yes" });
    else await rows("member_permission_overrides").insert({ user_id: person, perm, allowed: v === "yes" });
    qc.invalidateQueries({ queryKey: [keys.permAdmin] });
  };
  return (
    <div className="space-y-6">
      {has("custom_roles") ? <CustomRolesManager /> : <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Create your own roles (like Apprentice or Estimator) on a plan that includes <b>Custom staff roles</b>. <a className="text-primary underline" href="/billing">See plans</a></div>}
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="stack-table w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-2">Right</th><th className="px-4 py-2">Owner / admin</th>{roles.map((r) => <th key={r} className="px-4 py-2 capitalize">{label(r)}</th>)}</tr></thead>
          <tbody className="divide-y">{PERMS.map((p, i) => (
            <tr key={p.key}><td className="px-4 py-2">{(i === 0 || PERMS[i - 1]!.group !== p.group) && <div className="text-[10px] font-semibold uppercase text-muted-foreground">{p.group}</div>}{p.label}</td><td className="px-4 py-2 text-muted-foreground">Always</td>
              {roles.map((r) => <td key={r} className="px-4 py-2"><input type="checkbox" aria-label={`${label(r)} ${p.label}`} checked={val(r, p.key)} onChange={(e) => setRole(r, p.key, e.target.checked)} /></td>)}</tr>
          ))}</tbody>
        </table>
      </div>
      <div className="space-y-3 rounded-lg border bg-card p-4">
        <h3 className="font-semibold">Exceptions for one person</h3>
        <select aria-label="Person" className="h-9 rounded-md border bg-background px-2 text-sm" value={person} onChange={(e) => setPerson(e.target.value)}>
          <option value="">Choose a team member…</option>
          {staff.filter((s) => !s.roles.includes("owner") && !s.roles.includes("admin")).map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.roles.join(", ")})</option>)}
        </select>
        {person && <div className="grid gap-2 sm:grid-cols-2">{PERMS.map((p) => { const cur = ov.find((o) => o.perm === p.key); return (
          <label key={p.key} className="flex items-center justify-between gap-2 text-sm">{p.label}
            <select className="h-8 rounded border bg-background px-1" value={cur ? (cur.allowed ? "yes" : "no") : ""} onChange={(e) => setOverride(p.key, e.target.value as "" | "yes" | "no")}><option value="">Same as role</option><option value="yes">Allow</option><option value="no">Block</option></select>
          </label>); })}</div>}
      </div>
    </div>
  );
}

function TemplatesEditor() {
  const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: [keys.docTemplates], queryFn: async () => (await customiseRepo.docTemplates()).data ?? [] });
  const { data: msgs = [] } = useQuery({ queryKey: [keys.messageTemplates], queryFn: async () => (await customiseRepo.messageTemplates()).data ?? [] });
  const [n, setN] = useState({ kind: "quote_terms", name: "", body: "" });
  const [sn, setSn] = useState({ name: "", body: "" });
  const kinds: [string, string][] = [["quote_terms", "Quote terms"], ["invoice_note", "Invoice note"], ["job_report", "Job report intro"], ["contract", "Contract wording"], ["signoff", "Sign-off wording"]];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-3">
        <h3 className="font-semibold">Document wording</h3>
        {data.map((t) => (
          <div key={t.id} className="space-y-2 rounded-lg border bg-card p-4">
            <div className="flex items-center justify-between text-sm"><b>{t.name}</b><span className="text-xs text-muted-foreground">{kinds.find((k) => k[0] === t.kind)?.[1] ?? t.kind}{t.is_default ? " · default" : ""}</span></div>
            <Textarea defaultValue={t.body} rows={3} onBlur={async (e) => { await rows("doc_templates").update(t.id, { body: e.target.value }); toast.success("Saved"); }} />
            <div className="flex gap-3 text-xs"><button className="text-primary" onClick={async () => { await rows("doc_templates").updateWhere("kind", t.kind, { is_default: false }); await rows("doc_templates").update(t.id, { is_default: true }); qc.invalidateQueries({ queryKey: [keys.docTemplates] }); }}>Make default</button><Del onClick={async () => { await rows("doc_templates").remove(t.id); qc.invalidateQueries({ queryKey: [keys.docTemplates] }); }} /></div>
          </div>
        ))}
        <form className="space-y-2 rounded-lg border border-dashed p-4" onSubmit={async (e) => { e.preventDefault(); if (!n.name) return; await rows("doc_templates").insert(n); setN({ ...n, name: "", body: "" }); qc.invalidateQueries({ queryKey: [keys.docTemplates] }); }}>
          <div className="flex gap-2"><select aria-label="Kind" className="h-9 rounded-md border bg-background px-2 text-sm" value={n.kind} onChange={(e) => setN({ ...n, kind: e.target.value })}>{kinds.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><Input placeholder="Name" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} /></div>
          <Textarea placeholder="Wording" value={n.body} onChange={(e) => setN({ ...n, body: e.target.value })} />
          <Button type="submit" size="sm">Add template</Button>
        </form>
      </div>
      <div className="space-y-3">
        <h3 className="font-semibold">Email & text messages</h3>
        <p className="text-xs text-muted-foreground">Placeholders: {"{client} {business} {tech} {date} {number} {amount} {link} {eta}"}</p>
        {msgs.map((m) => (
          <div key={m.id} className="space-y-2 rounded-lg border bg-card p-4">
            <div className="flex justify-between text-sm"><b>{m.name}</b><span className="text-xs uppercase text-muted-foreground">{m.channel}</span></div>
            {m.channel === "email" && <Input defaultValue={m.subject ?? ""} aria-label="Subject" onBlur={async (e) => { await rows("message_templates").update(m.id, { subject: e.target.value }); }} />}
            <Textarea defaultValue={m.body} rows={3} onBlur={async (e) => { await rows("message_templates").update(m.id, { body: e.target.value }); toast.success("Saved"); }} />
            {m.key.startsWith("snippet_") && <button className="text-xs text-destructive" onClick={async () => { await fieldPlusRepo.deleteSnippet(m.id); qc.invalidateQueries({ queryKey: [keys.messageTemplates] }); qc.invalidateQueries({ queryKey: [keys.snippets] }); }}>Delete snippet</button>}
          </div>
        ))}
        <form className="space-y-2 rounded-lg border border-dashed p-4" onSubmit={async (e) => { e.preventDefault(); if (!sn.name || !sn.body) return; try { await fieldPlusRepo.saveSnippet({ key: `snippet_${Date.now()}`, name: sn.name, body: sn.body, channel: "sms" }); setSn({ name: "", body: "" }); qc.invalidateQueries({ queryKey: [keys.messageTemplates] }); qc.invalidateQueries({ queryKey: [keys.snippets] }); toast.success("Snippet added — it shows under Text on every job"); } catch (err) { toast.error(err); } }}>
          <p className="text-sm font-medium">New quick-text snippet</p>
          <Input placeholder="Name (e.g. Gate code needed)" value={sn.name} onChange={(e) => setSn({ ...sn, name: e.target.value })} />
          <Textarea placeholder="Hi {client}, …  (use {client} {tech} {address} {job})" value={sn.body} onChange={(e) => setSn({ ...sn, body: e.target.value })} />
          <Button type="submit" size="sm">Add snippet</Button>
        </form>
      </div>
    </div>
  );
}

function MenuEditor() {
  const qc = useQueryClient();
  const { data: s } = useSettings();
  const { data: customRoles = [] } = useCustomRoles();
  const [phoneRole, setPhoneRole] = useState("staff");
  if (!s) return null;
  const hidden = (s.menu_hidden ?? {}) as Record<string, string[]>;
  const tiles = s.dashboard_tiles ?? [];
  const save = async (patch: TablesUpdate<"business_settings">) => { const { error } = await rows("business_settings").update(s.id, patch); if (error) toast.error(error.message); qc.invalidateQueries({ queryKey: [keys.settings] }); };
  const menuRoles: [string, string][] = [["admin", "Owner & admin"], ["office", "Office"], ["staff", "Field staff"], ...customRoles.map((c) => [`custom:${c.id}`, c.name] as [string, string])];
  const menuPages = NAV_ITEMS.filter((n) => !["/settings", "/customise", "/billing"].includes(n.to));
  const toggle = (role: string, to: string) => { const cur = hidden[role] ?? []; save({ menu_hidden: { ...hidden, [role]: cur.includes(to) ? cur.filter((x) => x !== to) : [...cur, to] } }); };
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
      <div className="space-y-2 rounded-lg border bg-card p-4">
        <h3 className="font-semibold">Dashboard tiles</h3>
        {TILES.map(([k, l]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={tiles.includes(k)} onChange={() => save({ dashboard_tiles: tiles.includes(k) ? tiles.filter((x) => x !== k) : [...tiles, k] })} />{l}</label>)}
      </div>
      <div className="space-y-2 rounded-lg border bg-card p-4">
        <h3 className="font-semibold">Menu items each role sees</h3>
        <p className="text-xs text-muted-foreground">Untick to hide a page from that role's menu. Owners and admins always keep Settings, Customise, Plan & billing, Help and My preferences.</p>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" defaultChecked={typeof window !== "undefined" && localStorage.getItem("mt_show_all_menu") === "1"} onChange={(e) => { localStorage.setItem("mt_show_all_menu", e.target.checked ? "1" : "0"); window.location.reload(); }} />Show me every page anyway (just on this device)</label>
        <div className="space-y-3 md:hidden">
          <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Role">
            {menuRoles.map(([r, l]) => <Button key={r} role="tab" aria-selected={phoneRole === r} size="sm" variant={phoneRole === r ? "default" : "outline"} className="shrink-0" onClick={() => setPhoneRole(r)}>{l}</Button>)}
          </div>
          <ul className="divide-y rounded-md border">
            {menuPages.map((n) => (
              <li key={n.to} className="flex min-h-12 items-center justify-between gap-3 px-3"><span className="min-w-0 truncate text-sm">{n.label}</span><Switch aria-label={`${n.label} visible`} checked={!(hidden[phoneRole] ?? []).includes(n.to)} onCheckedChange={() => toggle(phoneRole, n.to)} /></li>
            ))}
          </ul>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">Quick presets for</span>
          <select aria-label="Preset role" className="h-8 rounded-md border bg-background px-2" value={phoneRole} onChange={(e) => setPhoneRole(e.target.value)}>{menuRoles.map(([r, l]) => <option key={r} value={r}>{l}</option>)}</select>
          <Button size="sm" variant="outline" onClick={() => save({ menu_hidden: { ...hidden, [phoneRole]: menuPages.filter((n) => !FIELD_PAGES.includes(n.to)).map((n) => n.to) } })}>Technician</Button>
          <Button size="sm" variant="outline" onClick={() => save({ menu_hidden: { ...hidden, [phoneRole]: menuPages.filter((n) => OFFICE_HIDDEN.includes(n.to)).map((n) => n.to) } })}>Office</Button>
          <Button size="sm" variant="outline" onClick={() => save({ menu_hidden: { ...hidden, [phoneRole]: menuPages.filter((n) => !SUB_PAGES.includes(n.to)).map((n) => n.to) } })}>Subcontractor</Button>
          <Button size="sm" variant="ghost" onClick={() => save({ menu_hidden: { ...hidden, [phoneRole]: [] } })}>Show everything</Button>
        </div>
        <div className="hidden overflow-x-auto md:block"><table className="w-full text-sm"><thead className="text-left text-xs uppercase text-muted-foreground"><tr><th className="py-1">Page</th>{menuRoles.map(([, l]) => <th key={l} className="px-1">{l}</th>)}</tr></thead>
          <tbody className="divide-y">{menuPages.map((n) => (
            <tr key={n.to}><td className="py-1">{n.label}</td>{menuRoles.map(([r, l]) => <td key={r} className="px-1"><input type="checkbox" aria-label={`${l} ${n.label}`} checked={!(hidden[r] ?? []).includes(n.to)} onChange={() => toggle(r, n.to)} /></td>)}</tr>
          ))}</tbody></table></div>
      </div>
    </div>
  );
}

// Menu presets (ServiceM8-style): technicians see only field pages; office sees everything but platform tools.
const FIELD_PAGES = ["/my-day", "/jobs", "/calendar", "/clients", "/timesheets", "/forms", "/scan", "/tools", "/help", "/preferences", "/inbox"];
const SUB_PAGES = ["/my-day", "/jobs", "/timesheets", "/subcontractor-bills", "/help", "/preferences"];
const OFFICE_HIDDEN = ["/platform", "/payroll", "/security"];

function HoursEditor() {
  const qc = useQueryClient();
  const { data: s } = useSettings();
  const [q, setQ] = useState("");
  if (!s) return null;
  const wh = (s.working_hours ?? { start: "07:00", end: "16:00", days: [1, 2, 3, 4, 5] }) as { start: string; end: string; days: number[] };
  const qs = (s.booking_questions ?? []) as { label: string; type: string }[];
  const save = async (patch: TablesUpdate<"business_settings">) => { const { error } = await rows("business_settings").update(s.id, patch); if (error) toast.error(error.message); else toast.success("Saved"); qc.invalidateQueries({ queryKey: [keys.settings] }); };
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-3 rounded-lg border bg-card p-4">
        <h3 className="font-semibold">Working hours</h3>
        <div className="flex items-center gap-2 text-sm"><Input type="time" aria-label="Start" defaultValue={wh.start} onBlur={(e) => save({ working_hours: { ...wh, start: e.target.value } })} className="w-32" /> to <Input type="time" aria-label="End" defaultValue={wh.end} onBlur={(e) => save({ working_hours: { ...wh, end: e.target.value } })} className="w-32" /></div>
        <div className="flex flex-wrap gap-2 text-sm">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => <label key={d} className="flex items-center gap-1"><input type="checkbox" checked={wh.days.includes(i)} onChange={() => save({ working_hours: { ...wh, days: wh.days.includes(i) ? wh.days.filter((x) => x !== i) : [...wh.days, i].sort() } })} />{d}</label>)}</div>
        <h3 className="pt-2 font-semibold">Numbering</h3>
        <div className="grid grid-cols-3 gap-2 text-xs">{(["job_prefix", "quote_prefix", "invoice_prefix"] as const).map((k) => <label key={k} className="space-y-1">{k.split("_")[0]} prefix<Input defaultValue={(s[k] as string | null) ?? ""} onBlur={(e) => save({ [k]: e.target.value } as TablesUpdate<"business_settings">)} /></label>)}</div>
      </div>
      <div className="space-y-3 rounded-lg border bg-card p-4">
        <h3 className="font-semibold">Booking page questions</h3>
        <p className="text-xs text-muted-foreground">Extra questions clients answer when they book online.</p>
        <ul className="divide-y text-sm">{qs.map((x, i) => <li key={i} className="flex items-center justify-between py-1.5">{x.label} <span className="text-xs text-muted-foreground">{x.type}</span><Del onClick={() => save({ booking_questions: qs.filter((_, j) => j !== i) })} /></li>)}</ul>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!q.trim()) return; save({ booking_questions: [...qs, { label: q.trim(), type: "text" }] }); setQ(""); }}><Input placeholder="e.g. Is there parking on site?" value={q} onChange={(e) => setQ(e.target.value)} /><Button type="submit" size="sm">Add</Button></form>
      </div>
    </div>
  );
}
