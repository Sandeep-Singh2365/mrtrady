import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const providers = z.enum(["xero", "myob", "quickbooks", "stripe", "square"]);
const origin = () => new URL(getRequest().url).origin;

async function adminOrg(context: { supabase: any; userId: string }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!isAdmin) throw new Error("Only the owner or an admin can manage connections");
  const { data: org } = await context.supabase.rpc("current_org_id");
  if (!org) throw new Error("No active business");
  return org as string;
}

/** Which providers have platform keys set, so their Connect buttons work. */
export const connectionsReady = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { providerReady } = await import("./connect.server");
    const { pushConfigured } = await import("./webpush.server");
    return {
      xero: providerReady("xero"), myob: providerReady("myob"), quickbooks: providerReady("quickbooks"), stripe: providerReady("stripe"), square: providerReady("square"),
      push: pushConfigured(), vapidPublicKey: process.env["VAPID_PUBLIC_KEY"] ?? null,
      platformFeePct: Number(process.env["PLATFORM_FEE_PCT"] ?? 0),
    };
  });

/** Start the provider's sign-in; returns the URL to open. */
export const startConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { provider: string }) => z.object({ provider: providers }).parse(d))
  .handler(async ({ data, context }) => {
    const org = await adminOrg(context);
    const c = await import("./connect.server");
    if (!c.providerReady(data.provider)) throw new Error("This connection isn't switched on yet — the platform keys still need to be added");
    const state = await c.makeState(org, context.userId, data.provider);
    return { url: c.authorizeUrl(data.provider, `${origin()}/api/public/oauth/${data.provider}`, state) };
  });

export const disconnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { provider: string }) => z.object({ provider: providers }).parse(d))
  .handler(async ({ data, context }) => {
    const org = await adminOrg(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const table = data.provider === "stripe" || data.provider === "square" ? "payment_accounts" : "integration_connections";
    await supabaseAdmin.from(table).update({ status: table === "payment_accounts" ? "not_connected" : "disconnected", token_enc: null }).eq("org_id", org).eq("provider", data.provider);
    return { ok: true };
  });

export const syncNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { provider: string }) => z.object({ provider: z.enum(["xero", "myob", "quickbooks"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const org = await adminOrg(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { syncOrg } = await import("./accounting-sync.server");
    return await syncOrg(supabaseAdmin, org, data.provider);
  });

/** Card terminal: start a payment for an invoice's balance. */
export const sendToTerminal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { invoiceId: string; provider: string; amount: number }) => z.object({ invoiceId: z.string().uuid(), provider: z.enum(["square", "stripe"]), amount: z.number().positive().max(100000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: inv } = await context.supabase.from("invoices").select("id,org_id,invoice_no,status,tax_rate,discount,invoice_lines(qty,unit_price),payments(amount),credit_notes(amount)").eq("id", data.invoiceId).maybeSingle();
    if (!inv) throw new Error("Invoice not found");
    if (inv.status === "void") throw new Error("This invoice is void");
    const { invoiceBalance, terminalChargeError } = await import("@mrtrady/domain/accounting");
    const { balance } = invoiceBalance(inv.invoice_lines ?? [], inv.tax_rate, inv.payments ?? [], inv.credit_notes ?? [], inv.discount ?? 0);
    const bad = terminalChargeError(data.amount, balance);
    if (bad) throw new Error(bad);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { startTerminal } = await import("./terminal.server");
    const { data: row } = await supabaseAdmin.from("terminal_payments").insert({ org_id: inv.org_id, invoice_id: inv.id, provider: data.provider, amount: data.amount }).select("id").single();
    try {
      const ref = await startTerminal(supabaseAdmin, inv.org_id, data.provider, data.amount, `Invoice #${inv.invoice_no}`);
      await supabaseAdmin.from("terminal_payments").update({ provider_ref: ref }).eq("id", row!.id);
      return { id: row!.id };
    } catch (e) {
      await supabaseAdmin.from("terminal_payments").update({ status: "failed", error: (e as Error).message }).eq("id", row!.id);
      throw e;
    }
  });

/** Shared check: invoice belongs to the caller's business and the amount fits the balance. */
async function payableInvoice(sb: any, invoiceId: string, amount: number) {
  const { data: inv } = await sb.from("invoices").select("id,org_id,invoice_no,status,client_id,tax_rate,discount,invoice_lines(qty,unit_price),payments(amount),credit_notes(amount)").eq("id", invoiceId).maybeSingle();
  if (!inv) throw new Error("Invoice not found");
  if (inv.status === "void") throw new Error("This invoice is void");
  const { invoiceBalance, terminalChargeError } = await import("@mrtrady/domain/accounting");
  const { balance } = invoiceBalance(inv.invoice_lines ?? [], inv.tax_rate, inv.payments ?? [], inv.credit_notes ?? [], inv.discount ?? 0);
  const bad = terminalChargeError(amount, balance);
  if (bad) throw new Error(bad);
  return inv;
}

/** Tap to Pay on the phone: create the payment the phone app's contactless reader will collect. */
export const startTapToPay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { invoiceId: string; amount: number }) => z.object({ invoiceId: z.string().uuid(), amount: z.number().positive().max(100000) }).parse(d))
  .handler(async ({ data, context }) => {
    const inv = await payableInvoice(context.supabase, data.invoiceId, data.amount);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createTapToPay } = await import("./terminal.server");
    const t = await createTapToPay(supabaseAdmin, inv.org_id, data.amount, `Invoice #${inv.invoice_no}`);
    const { data: row } = await supabaseAdmin.from("terminal_payments").insert({ org_id: inv.org_id, invoice_id: inv.id, provider: "stripe_tap", amount: data.amount, provider_ref: t.paymentIntentId }).select("id").single();
    return { id: row!.id as string, clientSecret: t.clientSecret, connectionToken: t.connectionToken, locationId: t.locationId };
  });

/** Customer pays on their own phone: a secure card / Apple Pay / Google Pay link for the invoice balance (shown as a QR code). */
export const invoicePayLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { invoiceId: string; amount: number }) => z.object({ invoiceId: z.string().uuid(), amount: z.number().positive().max(100000) }).parse(d))
  .handler(async ({ data, context }) => {
    const inv = await payableInvoice(context.supabase, data.invoiceId, data.amount);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: c } = await supabaseAdmin.from("clients").select("portal_token,email").eq("id", inv.client_id).maybeSingle();
    const { data: acct } = await supabaseAdmin.from("payment_accounts").select("account_ref,status").eq("org_id", inv.org_id).eq("provider", "stripe").maybeSingle();
    const { getRequest } = await import("@tanstack/react-start/server");
    const origin = new URL(getRequest().url).origin;
    const back = c?.portal_token ? `${origin}/portal/${c.portal_token}` : origin;
    const { createCheckout } = await import("./integrations.server");
    const r = await createCheckout({ amount: data.amount, name: `Invoice #${inv.invoice_no}`, email: c?.email ?? null, successUrl: `${back}?paid=1`, cancelUrl: back, metadata: { kind: "invoice", invoice_id: inv.id, tip: "0" }, stripeAccount: acct?.status === "connected" ? acct.account_ref : null });
    if (!r.ok) return { url: null, error: r.reason === "not_configured" ? "Card payments aren't switched on yet — add your Stripe keys in Settings" : "The payment link couldn't be created" };
    return { url: r.url as string, error: null };
  });

export const checkTerminal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: tp } = await context.supabase.from("terminal_payments").select("*").eq("id", data.id).maybeSingle();
    if (!tp || !tp.provider_ref) return { status: tp?.status ?? "failed" };
    if (tp.status !== "pending") return { status: tp.status };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { terminalStatus } = await import("./terminal.server");
    const status = await terminalStatus(supabaseAdmin, tp.org_id, tp.provider as "square" | "stripe" | "stripe_tap", tp.provider_ref);
    if (status !== "pending") {
      await supabaseAdmin.from("terminal_payments").update({ status }).eq("id", tp.id);
      if (status === "completed" && tp.invoice_id) await supabaseAdmin.from("payments").insert({ org_id: tp.org_id, invoice_id: tp.invoice_id, amount: tp.amount, method: tp.provider === "stripe_tap" ? "card (tap to pay)" : `card (${tp.provider} terminal)`, reference: tp.provider_ref, paid_at: new Date().toISOString().slice(0, 10) });
    }
    return { status };
  });

/** Send a test push to the signed-in person's devices. */
export const testPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { sendPush, pushConfigured } = await import("./webpush.server");
    if (!pushConfigured()) throw new Error("Push isn't configured");
    const { data: subs } = await context.supabase.from("push_subscriptions").select("*").eq("user_id", context.userId);
    let sent = 0;
    for (const s of subs ?? []) {
      const st = await sendPush(s, { title: "Mr Trady", body: "Notifications are working on this device.", link: "/dashboard" });
      if (st === 404 || st === 410) await context.supabase.from("push_subscriptions").delete().eq("id", s.id); else if (st < 300) sent++;
    }
    return { sent };
  });
