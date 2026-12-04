/* eslint-disable @typescript-eslint/no-explicit-any */
// Two-way sync. Out: contacts, invoices and payments from Mr Trady (the main record for invoice content).
// In: payments recorded in the accounting system against synced invoices (only the missing amount is added, never removed).
import { refreshToken, seal, tokenExpired, unseal, type Provider } from "./connect.server";
import { toMyobInvoice, toQboInvoice, toXeroInvoice, type SyncSettings } from "@mrtrady/domain/syncMap";

type DB = any;

async function ok(r: Response, what: string) {
  const text = await r.text();
  if (!r.ok) throw new Error(`${what} failed [${r.status}]: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}


type PushCtx = { conn: any; token: string; settings: SyncSettings & Record<string, string>; inv: any; cl: any; lines: any[]; base: any; contactCache: Map<string, string> };
interface AccountingAdapter {
  pushInvoice(ctx: PushCtx): Promise<string>;
  /** Amount paid in the accounting system; omitted when the provider can't report it. */
  readPaid?(ctx: { conn: any; token: string; ext: string }): Promise<number>;
}
// Provider registry: add accounting systems here instead of branching on names.
const ACCOUNTING: Record<string, AccountingAdapter> = {
  xero: {
  async pushInvoice({ conn, token, settings, inv, cl, lines, base, contactCache }) {
    let external = "";
        const h = { Authorization: `Bearer ${token}`, "xero-tenant-id": conn.tenant_ref, Accept: "application/json", "Content-Type": "application/json" };
        let cid = contactCache.get(cl.id);
        if (!cid) { const r = await ok(await fetch("https://api.xero.com/api.xro/2.0/Contacts", { method: "POST", headers: h, body: JSON.stringify({ Contacts: [{ Name: cl.name, EmailAddress: cl.email ?? undefined }] }) }), "Xero contact"); cid = r.Contacts[0].ContactID as string; contactCache.set(cl.id, cid); }
        const r = await ok(await fetch("https://api.xero.com/api.xro/2.0/Invoices", { method: "POST", headers: h, body: JSON.stringify({ Invoices: [toXeroInvoice(base, lines, cid, settings)] }) }), "Xero invoice");
        external = r.Invoices[0].InvoiceID;
        for (const p of inv.payments ?? []) await ok(await fetch("https://api.xero.com/api.xro/2.0/Payments", { method: "PUT", headers: h, body: JSON.stringify({ Invoice: { InvoiceID: external }, Account: { Code: settings.bank_account || "090" }, Date: p.paid_at, Amount: p.amount }) }), "Xero payment");
          return external;
  },
    async readPaid({ conn, token, ext }) {
      const r = await ok(await fetch(`https://api.xero.com/api.xro/2.0/Invoices/${ext}`, { headers: { Authorization: `Bearer ${token}`, "xero-tenant-id": conn.tenant_ref, Accept: "application/json" } }), "Xero invoice read");
      return Number(r.Invoices?.[0]?.AmountPaid ?? 0);
    },
  },
  quickbooks: {
  async pushInvoice({ conn, token, settings, inv, cl, lines, base, contactCache }) {
    let external = "";
        const realm = conn.tenant_ref;
        const api = `https://quickbooks.api.intuit.com/v3/company/${realm}`;
        const h = { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" };
        let cid = contactCache.get(cl.id);
        if (!cid) {
          const q = await ok(await fetch(`${api}/query?query=${encodeURIComponent(`select Id from Customer where DisplayName = '${String(cl.name).replace(/'/g, "\\'")}'`)}`, { headers: h }), "QuickBooks customer lookup");
          cid = q.QueryResponse?.Customer?.[0]?.Id ?? (await ok(await fetch(`${api}/customer`, { method: "POST", headers: h, body: JSON.stringify({ DisplayName: cl.name, PrimaryEmailAddr: cl.email ? { Address: cl.email } : undefined }) }), "QuickBooks customer")).Customer.Id;
          contactCache.set(cl.id, cid!);
        }
        const r = await ok(await fetch(`${api}/invoice`, { method: "POST", headers: h, body: JSON.stringify(toQboInvoice(base, lines, cid!, settings)) }), "QuickBooks invoice");
        external = r.Invoice.Id;
        for (const p of inv.payments ?? []) await ok(await fetch(`${api}/payment`, { method: "POST", headers: h, body: JSON.stringify({ CustomerRef: { value: cid }, TotalAmt: p.amount, TxnDate: p.paid_at, Line: [{ Amount: p.amount, LinkedTxn: [{ TxnId: external, TxnType: "Invoice" }] }] }) }), "QuickBooks payment");
          return external;
  },
    async readPaid({ conn, token, ext }) {
      const r = await ok(await fetch(`https://quickbooks.api.intuit.com/v3/company/${conn.tenant_ref}/invoice/${ext}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } }), "QuickBooks invoice read");
      return Number(r.Invoice?.TotalAmt ?? 0) - Number(r.Invoice?.Balance ?? 0);
    },
  },
  myob: {
  async pushInvoice({ conn, token, settings, inv, cl, lines, base, contactCache }) {
    let external = "";
        const uri = conn.tenant_ref;
        const h = { Authorization: `Bearer ${token}`, "x-myobapi-key": process.env["MYOB_CLIENT_ID"] ?? "", "x-myobapi-version": "v2", Accept: "application/json", "Content-Type": "application/json" };
        let cid = contactCache.get(cl.id);
        if (!cid) {
          const r = await fetch(`${uri}/Contact/Customer`, { method: "POST", headers: h, body: JSON.stringify({ CompanyName: cl.name, IsIndividual: false, SellingDetails: { TaxCode: { UID: settings.myob_tax_uid }, FreightTaxCode: { UID: settings.myob_tax_uid } } }) });
          if (!r.ok) await ok(r, "MYOB customer");
          cid = (r.headers.get("location") ?? "").split("/").pop()!;
          contactCache.set(cl.id, cid);
        }
        const r = await fetch(`${uri}/Sale/Invoice/Service`, { method: "POST", headers: h, body: JSON.stringify(toMyobInvoice(base, lines, cid, settings)) });
        if (!r.ok) await ok(r, "MYOB invoice");
        external = (r.headers.get("location") ?? "").split("/").pop() ?? "";
          return external;
  },
  },
};
export function adapterFor(provider: string): AccountingAdapter {
  const a = ACCOUNTING[provider];
  if (!a) throw new Error(`Unknown accounting provider: ${provider}`);
  return a;
}

async function session(db: DB, orgId: string, provider: Provider) {
  const { data: conn } = await db.from("integration_connections").select("*").eq("org_id", orgId).eq("provider", provider).maybeSingle();
  if (!conn || conn.status !== "connected") throw new Error("Not connected");
  let tok = await unseal<Record<string, unknown>>(conn.token_enc);
  if (!tok) throw new Error("Connection has no saved sign-in; reconnect it");
  if (tokenExpired(tok)) {
    tok = await refreshToken(provider, tok);
    await db.from("integration_connections").update({ token_enc: await seal(tok) }).eq("id", conn.id);
  }
  return { conn, token: String(tok["access_token"]), settings: (conn.settings ?? {}) as SyncSettings & Record<string, string> };
}

/** Sync invoices from the last 90 days that haven't gone across yet (max 40 per run). */
export async function syncOrg(db: DB, orgId: string, provider: Provider) {
  const { conn, token, settings } = await session(db, orgId, provider);
  const since = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  const { data: done } = await db.from("sync_jobs").select("record_id").eq("org_id", orgId).eq("provider", provider).eq("entity", "invoice").eq("status", "done");
  const doneIds = new Set((done ?? []).map((d: any) => d.record_id));
  const { data: bs } = await db.from("business_settings").select("invoice_prefix").eq("org_id", orgId).maybeSingle();
  const { data: invs } = await db.from("invoices").select("*, clients(id,name,email,phone,billing_address), invoice_lines(description,qty,unit_price,sort), payments(id,amount,paid_at)").eq("org_id", orgId).neq("status", "draft").neq("status", "void").gte("issue_date", since).order("issue_date").limit(200);
  const todo = (invs ?? []).filter((i: any) => !doneIds.has(i.id)).slice(0, 40);
  let synced = 0, failed = 0;
  const contactCache = new Map<string, string>();
  for (const inv of todo) {
    const { data: job } = await db.from("sync_jobs").insert({ org_id: orgId, provider, entity: "invoice", record_id: inv.id, status: "running", attempts: 1 }).select("id").single();
    try {
      const cl = inv.clients ?? { id: "none", name: "Cash sale" };
      const lines = [...(inv.invoice_lines ?? [])].sort((a: any, b: any) => a.sort - b.sort);
      const base = { ...inv, prefix: bs?.invoice_prefix };
      const external = await adapterFor(provider).pushInvoice({ conn, token, settings, inv, cl, lines, base, contactCache });
      await db.from("sync_jobs").update({ status: "done", external_id: external, done_at: new Date().toISOString() }).eq("id", job.id);
      synced++;
    } catch (e) {
      failed++;
      await db.from("sync_jobs").update({ status: "failed", error: (e as Error).message.slice(0, 500), done_at: new Date().toISOString() }).eq("id", job.id);
    }
  }
  let pulled = 0;
  try { pulled = await pullPayments(db, orgId, provider, conn, token); } catch (e) { failed++; await db.from("sync_jobs").insert({ org_id: orgId, provider, entity: "payment_in", status: "failed", attempts: 1, error: (e as Error).message.slice(0, 500), done_at: new Date().toISOString() }); }
  await db.from("integration_connections").update({ last_sync_at: new Date().toISOString(), last_error: failed ? `${failed} record(s) failed — see the sync log` : null }).eq("id", conn.id);
  return { synced, failed, pulled, remaining: Math.max(0, (invs?.length ?? 0) - doneIds.size - todo.length) };
}

/** After connecting, find which organisation/company the business picked. */
export async function discoverTenant(provider: Provider, tok: Record<string, unknown>) {
  const at = String(tok["access_token"]);
  if (provider === "xero") {
    const r = await ok(await fetch("https://api.xero.com/connections", { headers: { Authorization: `Bearer ${at}` } }), "Xero organisations");
    return { ref: r[0]?.tenantId as string, name: r[0]?.tenantName as string };
  }
  if (provider === "quickbooks") return { ref: String(tok["realmId"] ?? ""), name: "QuickBooks company" };
  if (provider === "myob") {
    const r = await ok(await fetch("https://api.myob.com/accountright/", { headers: { Authorization: `Bearer ${at}`, "x-myobapi-key": process.env["MYOB_CLIENT_ID"] ?? "", "x-myobapi-version": "v2", Accept: "application/json" } }), "MYOB company files");
    return { ref: r[0]?.Uri as string, name: r[0]?.Name as string };
  }
  return { ref: "", name: "" };
}

/** Bring back payments made in Xero/QuickBooks for invoices we sent there. Adds only the missing amount. */
async function pullPayments(db: DB, orgId: string, provider: Provider, conn: any, token: string) {
  if (!adapterFor(provider).readPaid) return 0;
  const { data: links } = await db.from("sync_jobs").select("record_id,external_id").eq("org_id", orgId).eq("provider", provider).eq("entity", "invoice").eq("status", "done").not("external_id", "is", null).order("done_at", { ascending: false }).limit(100);
  if (!links?.length) return 0;
  const { data: invs } = await db.from("invoices").select("id,status,payments(amount)").in("id", links.map((l: any) => l.record_id)).neq("status", "paid").neq("status", "void");
  let added = 0;
  for (const inv of invs ?? []) {
    const ext = links.find((l: any) => l.record_id === inv.id)?.external_id;
    if (!ext) continue;
    const paidThere = await adapterFor(provider).readPaid!({ conn, token, ext });
    const paidHere = (inv.payments ?? []).reduce((t: number, p: any) => t + Number(p.amount), 0);
    const diff = Math.round((paidThere - paidHere) * 100) / 100;
    if (diff > 0.009) {
      const { error } = await db.from("payments").insert({ invoice_id: inv.id, amount: diff, method: "bank", reference: `${provider} sync`, paid_at: new Date().toISOString().slice(0, 10) });
      if (!error) { added++; await db.from("sync_jobs").insert({ org_id: orgId, provider, entity: "payment_in", record_id: inv.id, external_id: ext, status: "done", attempts: 1, done_at: new Date().toISOString() }); }
    }
  }
  return added;
}
