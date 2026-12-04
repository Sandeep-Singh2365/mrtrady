import { businessRepo } from "@/lib/repos/business";
import { Pager } from "@/components/Pager";
import { ListState } from "@/components/ListState";
import { usePagedQuery } from "@/lib/use-paged-query";
import { readPage } from "@mrtrady/domain/paging";
import { createFileRoute } from "@/compat/router";
import { useState } from "react";
import { format } from "date-fns";
import { PageHeader } from "@/components/AppShell";
import { Table } from "@/components/Kit";
import { useStaff } from "@/lib/data";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/activity")({
  head: () => ({ meta: [{ title: "Activity log — Mr Trady" }, { name: "description", content: "Manage activity for your trade business in Mr Trady." }, { property: "og:title", content: "Activity log — Mr Trady" }, { property: "og:description", content: "Manage activity for your trade business." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Activity,
});

const LINK: Record<string, string> = { jobs: "/jobs/", quotes: "/quotes/", invoices: "/invoices/", clients: "/clients/" };
const ACCESS = ["organization_members", "custom_roles", "role_permissions", "member_permission_overrides", "invitations"];
const ENTITY_LABEL: Record<string, string> = { organization_members: "staff access", custom_roles: "role", role_permissions: "role permission", member_permission_overrides: "staff permission", invitations: "staff invite" };
function Changes({ c }: { c: unknown }) {
  if (!c || typeof c !== "object") return null;
  const entries = Object.entries(c as Record<string, { from?: unknown; to?: unknown }>).slice(0, 8);
  if (!entries.length) return null;
  const show = (v: unknown) => (v == null || v === "" ? "—" : typeof v === "object" ? JSON.stringify(v).slice(0, 60) : String(v).slice(0, 60));
  return <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">{entries.map(([k, v]) => <li key={k}><b>{k.replaceAll("_", " ")}</b>: {show(v?.from)} → {show(v?.to)}</li>)}</ul>;
}
const ACTION: Record<string, string> = { insert: "created", update: "changed", delete: "deleted" };

function Activity() {
  const { data: staff = [] } = useStaff();
  const [entity, setEntity] = useState("");
  const [who, setWho] = useState("");
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const pg = usePagedQuery("audit", { entity, who, action, from, to }, (a, b) => {
    return businessRepo.auditPage({ entity, who, action, from, to, access: ACCESS }, a, b);
  });
  const data = pg.rows;
  const name = (id: string | null) => (id ? staff.find((s) => s.id === id)?.full_name ?? "Someone" : "System / client");
  return (
    <>
      <PageHeader title="Activity log" subtitle="Who created, changed or deleted jobs, quotes, invoices, payments, clients and staff access — and what changed." />
      <div className="space-y-3 p-6">
        <div className="flex flex-wrap gap-2">
          <select aria-label="Type" className="h-9 rounded-md border bg-background px-2 text-sm" value={entity} onChange={(e) => setEntity(e.target.value)}>
            <option value="">Everything</option>
            {["jobs", "quotes", "invoices", "payments", "clients"].map((t) => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
            <option value="access">Staff access & roles</option>
          </select>
          <select aria-label="Action" className="h-9 rounded-md border bg-background px-2 text-sm" value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">Any action</option><option value="insert">Created</option><option value="update">Changed</option><option value="delete">Deleted</option>
          </select>
          <Input aria-label="From date" type="date" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input aria-label="To date" type="date" className="w-40" value={to} onChange={(e) => setTo(e.target.value)} />
          <select aria-label="Person" className="h-9 rounded-md border bg-background px-2 text-sm" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Everyone</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
          </select>
        </div>
        <ListState loading={pg.isLoading} error={pg.error} retry={pg.refetch} />
        <Table head={["When", "Who", "What"]} rows={data.map((a) => [
          format(new Date(a.created_at), "d MMM yyyy h:mm:ss a"),
          name(a.user_id),
          <div key="w"><span>{ENTITY_LABEL[a.entity ?? ""] ?? a.entity?.replace(/s$/, "")} {ACTION[a.action] ?? a.action}{a.entity && LINK[a.entity] && a.action !== "delete" && a.entity_id ? <> · <a className="text-primary hover:underline" href={`${LINK[a.entity]}${a.entity_id}`}>open record</a></> : ACCESS.includes(a.entity ?? "") ? <> · <a className="text-primary hover:underline" href="/staff">staff</a></> : null}</span><Changes c={(a as { changes?: unknown }).changes} /></div>,
        ])} />
        <Pager {...pg} />
      </div>
    </>
  );
}
