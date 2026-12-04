import { procedure } from "../../rpc/procedure";
import { z } from "zod";

const env = z.enum(["sandbox", "live"]);

export const resolvePaddlePrice = procedure({ access: "public", input: (d: { priceId: string; environment: "sandbox" | "live" }) =>
    z.object({ priceId: z.string().regex(/^[a-z_]{3,40}$/), environment: env }).parse(d) }, async ({ data }) => {
    // Ported: Lovable's gateway filtered by external_id; Paddle's API doesn't, so resolvePriceId maps it.
    const { resolvePriceId } = await import("../../integrations/paddle");
    const id = await resolvePriceId(data.environment, data.priceId);
    if (!id) throw new Error("Price not found");
    return id;
  });

/** Owner-only: link to manage card, cancel and see invoices. */
export const billingPortal = procedure({ access: "user" }, async ({ context }) => {
    const { db } = context;
    const org = (await db.rpc("current_org_id")).data;
    if (!org || (await db.rpc("org_role", { _org: org })).data !== "owner") throw new Error("Only the business owner can manage billing");
    const { data: sub } = await db.from("subscriptions").select("provider_customer,provider_subscription,environment").eq("org_id", org).maybeSingle();
    if (!sub?.provider_customer) throw new Error("No paid subscription yet");
    const { getPaddleClient } = await import("../../integrations/paddle");
    const s = await getPaddleClient(sub.environment as "sandbox" | "live").customerPortalSessions.create(sub.provider_customer, sub.provider_subscription ? [sub.provider_subscription] : []);
    return { url: s.urls.general.overview };
  });
