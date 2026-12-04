import { createFileRoute } from "@tanstack/react-router";
import { billableOrgs, paddleToSub } from "@mrtrady/domain/saas";

type Item = { quantity: number; price: { importMeta?: { externalId?: string } | null } };

export const Route = createFileRoute("/api/public/payments/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const env = new URL(request.url).searchParams.get("env") === "live" ? "live" : "sandbox";
        try {
          const { verifyWebhook, EventName } = await import("@/lib/paddle.server");
          const event = await verifyWebhook(request, env);
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const d = event.data as any;
          if (event.eventType === EventName.SubscriptionCreated || event.eventType === EventName.SubscriptionUpdated || event.eventType === EventName.SubscriptionCanceled) {
            const ids = ((d.items ?? []) as Item[]).map((i) => ({ id: i.price.importMeta?.externalId ?? "", qty: i.quantity }));
            const mapped = paddleToSub(event.eventType === EventName.SubscriptionCanceled ? "canceled" : d.status, ids);
            const cd = (d.customData ?? null) as { orgId?: unknown; orgIds?: unknown; userId?: unknown } | null;
            const asked = [cd?.orgId, ...(Array.isArray(cd?.orgIds) ? cd.orgIds : [])].filter((x): x is string => typeof x === "string");
            const { data: mem } = asked.length && typeof cd?.userId === "string"
              ? await supabaseAdmin.from("organization_members").select("org_id,user_id,role,active,support").eq("user_id", cd.userId).in("org_id", asked)
              : { data: [] };
            const orgIds = billableOrgs(cd, mem ?? []);
            if (asked.length && !orgIds.length) console.error("subscription customData rejected: payer is not owner/admin of the business");
            const patch = {
              status: mapped.status,
              ...(mapped.planId ? { plan_id: mapped.planId, billing_interval: mapped.interval, extra_seats: mapped.extraSeats } : {}),
              current_period_end: d.currentBillingPeriod?.endsAt ?? null,
              cancel_at_period_end: d.scheduledChange?.action === "cancel",
              provider: "paddle", provider_customer: d.customerId, provider_subscription: d.id,
              environment: env, updated_at: new Date().toISOString(),
            };
            const q = supabaseAdmin.from("subscriptions").update(patch);
            // Bind only to verified businesses; later events without customData match the stored subscription id.
            const { error } = orgIds.length ? await q.in("org_id", orgIds) : await q.eq("provider_subscription", d.id);
            if (error) console.error("subscription update failed", error);
          } else {
            console.log("Unhandled event:", event.eventType);
          }
          return Response.json({ received: true });
        } catch (e) {
          console.error("Webhook error:", e);
          return new Response("Webhook error", { status: 400 });
        }
      },
    },
  },
});
