import { accountRepo } from "@/lib/repos/account";
import { keys } from "@/lib/queryKeys";
import { useOrg } from "@/lib/data";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@/compat/server-fn";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { Table } from "@/components/Kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMe } from "@/lib/auth";
import { connectionsReady, disconnect, startConnect, syncNow } from "@/lib/connections.functions";

export const Route = createFileRoute("/_authenticated/integrations")({
  head: () => ({ meta: [{ title: "Integrations — Mr Trady" }, { name: "description", content: "Connect accounting and card payment accounts." }] }),
  validateSearch: (s: Record<string, unknown>) => ({ result: typeof s["result"] === "string" ? (s["result"] as string) : undefined }),
  component: Integrations,
});

const ACCOUNTING = [
  { id: "xero", name: "Xero", blurb: "Contacts, invoices and payments are sent to Xero automatically every hour." },
  { id: "myob", name: "MYOB AccountRight", blurb: "Invoices go to your MYOB company file. Choose your income account and GST code below." },
  { id: "quickbooks", name: "QuickBooks Online", blurb: "Customers, invoices and payments are sent to QuickBooks." },
] as const;
const PAYMENTS = [
  { id: "stripe", name: "Stripe", blurb: "Clients pay invoices by card and the money goes straight into your own Stripe account. Works with Stripe Terminal readers." },
  { id: "square", name: "Square", blurb: "Take card payments on a Square Terminal on site, paid into your Square account." },
] as const;
const COMING = [
  { name: "Tyro", blurb: "Tyro terminals need Tyro partner approval for Mr Trady. We'll switch this on once approved." },
  { name: "Zeller", blurb: "Zeller's terminal API is in partner access; available once approved." },
  { name: "SumUp", blurb: "SumUp card readers — available once the SumUp app is approved." },
];

function Integrations() {
  const { data: orgInfo } = useOrg();
  const { data: me } = useMe();
  const qc = useQueryClient();
  const { result } = Route.useSearch();
  const ready = useServerFn(connectionsReady);
  const start = useServerFn(startConnect);
  const unlink = useServerFn(disconnect);
  const sync = useServerFn(syncNow);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { if (result) toast(result); }, [result]);
  const { data: status } = useQuery({ queryKey: [keys.connReady], queryFn: () => ready() });
  const { data: acc = [] } = useQuery({ queryKey: [keys.integrationConnections], queryFn: async () => (await accountRepo.connections()).data ?? [] });
  const { data: pay = [] } = useQuery({ queryKey: [keys.paymentAccounts], queryFn: async () => (await accountRepo.paymentAccounts()).data ?? [] });
  const { data: log = [] } = useQuery({ queryKey: [keys.syncJobs], queryFn: async () => (await accountRepo.syncJobs()).data ?? [] });
  const refresh = () => qc.invalidateQueries({ queryKey: [keys.integrationConnections] }).then(() => qc.invalidateQueries({ queryKey: [keys.paymentAccounts] })).then(() => qc.invalidateQueries({ queryKey: [keys.syncJobs] }));

  if (!me?.isAdmin) return <div className="p-6 text-muted-foreground">Only the owner or an admin can manage connections.</div>;

  const connect = async (p: string) => {
    setBusy(p);
    try { const r = await start({ data: { provider: p } }); window.location.href = r.url; } catch (e) { toast.error((e as Error).message); setBusy(null); }
  };
  const saveSettings = async (table: "integration_connections" | "payment_accounts", provider: string, settings: Record<string, string>, id?: string) => {
    const { error } = await accountRepo.saveProviderSettings(table, provider, settings, id);
    if (error) toast.error(error.message); else { toast.success("Saved"); refresh(); }
  };

  const onSync = async (id: string) => { setBusy(id); try { const r = await sync({ data: { provider: id } }); toast.success(`Sent ${r.synced}, failed ${r.failed}${r.remaining ? `, ${r.remaining} still to go` : ""}`); } catch (e) { toast.error((e as Error).message); } setBusy(null); refresh(); };
  const onUnlink = async (id: string, name: string) => { if (!confirm(`Disconnect ${name}?`)) return; await unlink({ data: { provider: id } }); refresh(); };
  const common = { busy, onConnect: connect, onSync, onUnlink, onSave: saveSettings };

  return (
    <>
      <PageHeader title="Integrations" subtitle="Optional: connect your accounting system and your own card payment accounts. Mr Trady's own accounting stays your main record." />
      <div className="space-y-6 p-6">
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold">Accounting sync</h2>
          <div className="grid gap-4 md:grid-cols-3">{ACCOUNTING.map((a) => <Box demo={!!orgInfo?.org?.is_demo} key={a.id} {...a} {...common} ready={!!status?.[a.id]} kind="accounting" row={acc.find((r) => r.provider === a.id)} />)}</div>
        </section>
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold">Card payments & terminals</h2>
          <div className="grid gap-4 md:grid-cols-2">{PAYMENTS.map((a) => <Box demo={!!orgInfo?.org?.is_demo} key={a.id} {...a} {...common} ready={!!status?.[a.id]} kind="payments" row={pay.find((r) => r.provider === a.id)} />)}</div>
          <div className="grid gap-4 md:grid-cols-3">{COMING.map((c) => <div key={c.name} className="rounded-lg border border-dashed bg-card p-4 text-sm"><b>{c.name}</b><p className="mt-1 text-muted-foreground">{c.blurb}</p></div>)}</div>
          {!!status?.platformFeePct && <p className="text-xs text-muted-foreground">A {status.platformFeePct}% platform fee applies to card payments.</p>}
        </section>
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold">Sync log</h2>
          <Table head={["When", "System", "Record", "Result", "Details"]} rows={log.map((l) => [format(new Date(l.created_at), "d MMM yyyy h:mma"), l.provider, l.entity, <span key="s" className={l.status === "failed" ? "text-destructive" : ""}>{l.status}</span>, l.error ?? l.external_id ?? ""])} />
        </section>
      </div>
    </>
  );
}

type BoxProps = { id: string; name: string; blurb: string; row?: { id: string; status: string | null; settings: unknown; [k: string]: unknown } | undefined; kind: "accounting" | "payments"; ready: boolean; busy: string | null; onConnect: (p: string) => void; onSync: (p: string) => void; onUnlink: (p: string, name: string) => void; demo?: boolean; onSave: (table: "integration_connections" | "payment_accounts", provider: string, s: Record<string, string>, id?: string) => void };
function Box({ id, name, blurb, row, kind, demo, ready: keys, busy, onConnect, onSync, onUnlink, onSave }: BoxProps) {
  const connected = row?.status === "connected";
  const fields = kind === "payments" ? (id === "square" ? [["device_id", "Square Terminal device ID"]] : [["reader_id", "Stripe reader ID (tmr_…)"]]) : id === "myob" ? [["myob_account_uid", "Income account UID"], ["myob_tax_uid", "GST tax code UID"]] : id === "quickbooks" ? [["qbo_item_id", "Default product/service ID"]] : [["sales_account", "Sales account code (default 200)"], ["bank_account", "Bank account code (default 090)"]];
  const [s, setS] = useState<Record<string, string>>((row?.settings as Record<string, string>) ?? {});
  return (
    <div className="space-y-3 rounded-lg border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">{name}</h3>
        <span className={`rounded-full px-2 py-0.5 text-xs ${connected ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"}`}>{connected ? (demo ? "Demo sample — not really linked" : "Connected") : "Not connected"}</span>
      </div>
      <p className="text-sm text-muted-foreground">{blurb}</p>
      {connected && <p className="text-xs">Linked to <b>{String(row?.["tenant_name"] ?? row?.["display_name"] ?? "account")}</b>{row?.["last_sync_at"] ? ` · last sync ${format(new Date(String(row["last_sync_at"])), "d MMM h:mma")}` : ""}</p>}
      {row?.["last_error"] ? <p className="text-xs text-destructive">{String(row["last_error"])}</p> : null}
      <div className="grid gap-2">{fields.map(([k, label]) => <Input key={k} placeholder={label} aria-label={label} value={s[k!] ?? ""} onChange={(e) => setS({ ...s, [k!]: e.target.value })} />)}</div>
      <div className="flex flex-wrap gap-2">
        {connected ? (
          <>
            {kind === "accounting" && <Button size="sm" disabled={busy === id} onClick={() => onSync(id)}>Sync now</Button>}
            <Button size="sm" variant="outline" onClick={() => onUnlink(id, name)}>Disconnect</Button>
          </>
        ) : (
          <Button size="sm" disabled={!keys || busy === id} onClick={() => onConnect(id)} title={keys ? "" : "Waiting on platform keys"}>{keys ? `Connect ${name}` : "Coming soon"}</Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => onSave(kind === "payments" ? "payment_accounts" : "integration_connections", id, s, row?.id)}>Save settings</Button>
      </div>
    </div>
  );
}
