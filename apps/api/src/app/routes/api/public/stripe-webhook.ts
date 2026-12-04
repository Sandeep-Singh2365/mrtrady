import { createFileRoute } from "@tanstack/react-router";
import { invoiceBalance } from "@mrtrady/domain/accounting";

// Stripe calls this after a card payment. Signature is verified with STRIPE_WEBHOOK_SECRET.
export const Route = createFileRoute("/api/public/stripe-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { verifyStripe } = await import("@/lib/integrations.server");
        const payload = await request.text();
        if (!(await verifyStripe(payload, request.headers.get("stripe-signature")))) return new Response("Bad signature", { status: 400 });
        const evt = JSON.parse(payload);
        if (evt.type === "invoice.paid" || evt.type === "customer.subscription.deleted") {
          const o = evt.data.object;
          const subId = evt.type === "invoice.paid" ? (o.subscription ?? o.parent?.subscription_details?.subscription) : o.id;
          if (!subId) return new Response("ignored");
          const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
          if (evt.type === "invoice.paid") await db.from("memberships").update({ last_billed: new Date().toISOString().slice(0, 10), active: true }).eq("stripe_subscription", subId);
          else await db.from("memberships").update({ active: false }).eq("stripe_subscription", subId);
          return new Response("ok");
        }
        if (evt.type !== "checkout.session.completed") return new Response("ignored");
        if (evt.data.object.mode === "subscription" && evt.data.object.metadata?.kind === "membership") {
          const s = evt.data.object;
          const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
          await db.from("memberships").update({ stripe_subscription: s.subscription, stripe_customer: s.customer, active: true, last_billed: new Date().toISOString().slice(0, 10) }).eq("id", s.metadata.membership_id);
          const { data: mem } = await db.from("memberships").select("org_id").eq("id", s.metadata.membership_id).maybeSingle();
          if (mem) await db.from("notifications").insert({ org_id: mem.org_id, title: "Membership card billing started", body: "A client set up automatic payments", link: "/memberships" });
          return new Response("ok");
        }
        const s = evt.data.object;
        if (s.payment_status !== "paid") return new Response("unpaid");
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        // Events from a business's own connected Stripe account must belong to that business.
        if (evt.account) {
          const orgOf = s.metadata?.kind === "invoice"
            ? (await db.from("invoices").select("org_id").eq("id", s.metadata.invoice_id).maybeSingle()).data?.org_id
            : (await db.from("quotes").select("org_id").eq("id", s.metadata?.quote_id ?? "").maybeSingle()).data?.org_id;
          const { data: acct } = await db.from("payment_accounts").select("org_id").eq("provider", "stripe").eq("account_ref", evt.account).maybeSingle();
          if (!orgOf || !acct || acct.org_id !== orgOf) return new Response("account mismatch", { status: 200 });
        }
        const amount = s.amount_total / 100;
        const today = new Date().toISOString().slice(0, 10);
        if (s.metadata?.kind === "invoice") {
          const tip = Number(s.metadata.tip || 0);
          const { error } = await db.from("payments").insert({ invoice_id: s.metadata.invoice_id, amount: Math.round((amount - tip) * 100) / 100, tip, method: "card", reference: s.payment_intent ?? s.id, paid_at: today, stripe_session: s.id });
          if (error && !error.message.includes("duplicate")) return new Response(error.message, { status: 500 });
          const { data: inv } = await db.from("invoices").select("id,job_id,tax_rate,discount,invoice_lines(qty,unit_price),payments(amount),credit_notes(amount)").eq("id", s.metadata.invoice_id).single();
          if (inv && invoiceBalance(inv.invoice_lines, inv.tax_rate, inv.payments, inv.credit_notes, inv.discount).fullyPaid) {
            await db.from("invoices").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", inv.id);
            if (inv.job_id) await db.from("jobs").update({ status: "paid" }).eq("id", inv.job_id);
          }
        } else if (s.metadata?.kind === "deposit") {
          const { data: q } = await db.from("quotes").select("id,org_id,deposit_paid,job_id").eq("id", s.metadata.quote_id).single();
          if (q) {
            await db.from("quotes").update({ deposit_paid: Number(q.deposit_paid) + amount }).eq("id", q.id);
            await db.from("notifications").insert({ org_id: q.org_id, title: "Deposit paid", body: `$${amount} paid online`, link: `/quotes/${q.id}` });
            if (q.job_id) await db.from("activity_log").insert({ job_id: q.job_id, message: `Deposit of $${amount} paid online` });
          }
        }
        return new Response("ok");
      },
    },
  },
});
