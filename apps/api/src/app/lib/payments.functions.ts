import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { invoiceBalance } from "@mrtrady/domain/accounting";
import { calcTotals, depositAmount, quoteActiveLines } from "@mrtrady/domain/money";

const token = z.string().regex(/^[a-f0-9]{32}$/);
const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;
const integ = () => import("./integrations.server");
/** The business's own connected Stripe account, if it has one. */
async function connectedStripe(db: Awaited<ReturnType<typeof admin>>, orgId: string | null) {
  if (!orgId) return null;
  const { data } = await db.from("payment_accounts").select("account_ref,status").eq("org_id", orgId).eq("provider", "stripe").maybeSingle();
  return data?.status === "connected" ? data.account_ref : null;
}
const origin = () => new URL(getRequest().url).origin;

export const paymentsEnabled = createServerFn({ method: "GET" }).handler(async () => (await integ()).channelStatus().payments);

/** Card payment for an invoice from the client portal. Optional tip on top. */
export const payInvoice = createServerFn({ method: "POST" })
  .inputValidator((d: { portalToken: string; invoiceId: string; tip?: number }) =>
    z.object({ portalToken: token, invoiceId: z.string().uuid(), tip: z.number().min(0).max(10000).optional() }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: c } = await db.from("clients").select("id,email").eq("portal_token", data.portalToken).maybeSingle();
    if (!c) throw new Error("Not found");
    const { data: inv } = await db.from("invoices").select("id,org_id,invoice_no,status,tax_rate,discount,client_id,invoice_lines(qty,unit_price),payments(amount),credit_notes(amount)").eq("id", data.invoiceId).eq("client_id", c.id).maybeSingle();
    if (!inv || inv.status === "void" || inv.status === "draft") throw new Error("Invoice not payable");
    const { balance } = invoiceBalance(inv.invoice_lines, inv.tax_rate, inv.payments, inv.credit_notes, inv.discount);
    if (balance <= 0) throw new Error("Invoice already paid");
    const tip = Math.round((data.tip ?? 0) * 100) / 100;
    const r = await (await integ()).createCheckout({
      amount: balance + tip, name: `Invoice #${inv.invoice_no}${tip ? " + tip" : ""}`, email: c.email,
      successUrl: `${origin()}/portal/${data.portalToken}?paid=1`, cancelUrl: `${origin()}/portal/${data.portalToken}`,
      metadata: { kind: "invoice", invoice_id: inv.id, tip: String(tip) },
      stripeAccount: await connectedStripe(db, inv.org_id),
    });
    if (!r.ok) throw new Error(r.reason === "not_configured" ? "Card payments are not switched on yet" : "Payment could not start");
    return { url: r.url };
  });

/** Deposit payment on an accepted quote. */
export const payQuoteDeposit = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string }) => z.object({ token }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: q } = await db.from("quotes").select("id,org_id,quote_no,status,tax_rate,deposit_pct,deposit_paid,chosen_option,clients(email),quote_lines(qty,unit_price,option_name,optional,selected)").eq("share_token", data.token).maybeSingle();
    if (!q || q.status !== "accepted") throw new Error("Quote not accepted");
    const total = calcTotals(quoteActiveLines(q.quote_lines, q.chosen_option), q.tax_rate).total;
    const due = Math.round((depositAmount(total, q.deposit_pct) - Number(q.deposit_paid)) * 100) / 100;
    if (due <= 0) throw new Error("No deposit due");
    const r = await (await integ()).createCheckout({
      amount: due, name: `Deposit — quote #${q.quote_no}`, email: q.clients?.email ?? null,
      successUrl: `${origin()}/q/${data.token}?paid=1`, cancelUrl: `${origin()}/q/${data.token}`,
      metadata: { kind: "deposit", quote_id: q.id },
      stripeAccount: await connectedStripe(db, q.org_id),
    });
    if (!r.ok) throw new Error(r.reason === "not_configured" ? "Card payments are not switched on yet" : "Payment could not start");
    return { url: r.url };
  });
