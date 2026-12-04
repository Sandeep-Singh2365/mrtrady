import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { membershipBilling } from "@mrtrady/domain/phase5b";

const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;
const integ = () => import("./integrations.server");
const origin = () => new URL(getRequest().url).origin;
const portalToken = z.string().regex(/^[a-f0-9]{32}$/);
const hubToken = z.string().regex(/^[a-f0-9]{32}$/);
const contractToken = z.string().regex(/^[a-f0-9]{36}$/);

async function makeHubLink(clientId: string, minutes: number) {
  const { randomToken, sha256 } = await integ();
  const t = randomToken();
  const db = await admin();
  await db.from("client_hub_tokens").insert({ client_id: clientId, token_hash: await sha256(t), expires_at: new Date(Date.now() + minutes * 60000).toISOString() });
  return `${origin()}/hub/${t}`;
}

// ---------- Client Hub ----------
/** Client types their email; if it matches a client we email a one-time sign-in link. Same answer either way. */
export const requestHubLink = createServerFn({ method: "POST" })
  .inputValidator((d: { email: string }) => z.object({ email: z.string().trim().email().max(200) }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: c } = await db.from("clients").select("id,name,email,org_id").ilike("email", data.email).limit(1).maybeSingle();
    if (c?.email) {
      const link = await makeHubLink(c.id, 60);
      const { data: biz } = await db.from("business_settings").select("name").eq("org_id", c.org_id).single();
      const body = `Hi ${c.name}, tap to open your ${biz?.name ?? ""} Client Hub (link works once, for 1 hour): ${link}`;
      const r = await (await integ()).sendEmail(c.email, "Your Client Hub sign-in link", body);
      await db.from("message_log").insert({ channel: "email", template_key: "client_hub", to_addr: c.email, subject: "Your Client Hub sign-in link", body, status: r.ok ? "sent" : "queued", client_id: c.id, sent_at: r.ok ? new Date().toISOString() : null, error: r.ok ? null : r.reason, attempts: r.ok ? 1 : 0 });
    }
    return { ok: true };
  });

/** Exchange a one-time link for the client's portal. */
export const openHub = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string }) => z.object({ token: hubToken }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const hash = await (await integ()).sha256(data.token);
    const { data: row } = await db.from("client_hub_tokens").select("id,client_id,expires_at,used_at").eq("token_hash", hash).maybeSingle();
    if (!row || row.used_at || new Date(row.expires_at) < new Date()) return { portal: null };
    await db.from("client_hub_tokens").update({ used_at: new Date().toISOString() }).eq("id", row.id);
    const { data: c } = await db.from("clients").select("portal_token").eq("id", row.client_id).single();
    return { portal: c?.portal_token ?? null };
  });

/** Office copies a sign-in link for a client (valid 7 days, once). */
export const officeHubLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { clientId: string }) => z.object({ clientId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: office } = await context.supabase.rpc("is_office", { _user_id: context.userId });
    if (!office) throw new Error("Forbidden");
    // Tenant check: the client must be visible to the caller in their active business (RLS-scoped read).
    const { data: own } = await context.supabase.from("clients").select("id").eq("id", data.clientId).maybeSingle();
    if (!own) throw new Error("Forbidden");
    return { link: await makeHubLink(data.clientId, 7 * 24 * 60) };
  });

/** Request new work from inside the Client Hub. */
export const hubRequestWork = createServerFn({ method: "POST" })
  .inputValidator((d: { portalToken: string; description: string; preferred_time?: string }) =>
    z.object({ portalToken, description: z.string().trim().min(3).max(3000), preferred_time: z.string().max(40).optional() }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: c } = await db.from("clients").select("id,name,email,phone,client_sites(address)").eq("portal_token", data.portalToken).maybeSingle();
    if (!c) throw new Error("Not found");
    const pt = data.preferred_time ? new Date(data.preferred_time) : null;
    const { error } = await db.from("requests").insert({ name: c.name, email: c.email, phone: c.phone, address: c.client_sites?.[0]?.address ?? null, description: data.description, client_id: c.id, source: "client_hub", preferred_time: pt && !isNaN(pt.getTime()) ? pt.toISOString() : null });
    if (error) throw new Error("Could not save request");
    return { ok: true };
  });

// ---------- Contracts ----------
export const getContract = createServerFn({ method: "GET" })
  .inputValidator((d: { token: string }) => z.object({ token: contractToken }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: c } = await db.from("contracts").select("org_id,title,body,status,signer_name,signed_at,clients(name)").eq("token", data.token).neq("status", "draft").maybeSingle();
    if (!c) return null;
    const { data: biz } = await db.from("business_settings").select("name,logo_url,brand_color,abn").eq("org_id", c.org_id).single();
    return { contract: c, business: biz };
  });

export const signContract = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string; name: string; signature: string }) =>
    z.object({ token: contractToken, name: z.string().trim().min(2).max(120), signature: z.string().startsWith("data:image/png;base64,").max(400000) }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: c } = await db.from("contracts").select("id,org_id,status,title,job_id").eq("token", data.token).maybeSingle();
    if (!c || c.status !== "sent") throw new Error("This contract can't be signed");
    await db.from("contracts").update({ status: "signed", signer_name: data.name, signature: data.signature, signed_at: new Date().toISOString() }).eq("id", c.id);
    await db.from("notifications").insert({ org_id: c.org_id, title: "Contract signed", body: `${c.title} — signed by ${data.name}`, link: "/contracts" });
    if (c.job_id) await db.from("activity_log").insert({ job_id: c.job_id, message: `Contract "${c.title}" signed by ${data.name}` });
    return { ok: true };
  });

// ---------- Membership card billing ----------
export const startMembershipBilling = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { membershipId: string }) => z.object({ membershipId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: office } = await context.supabase.rpc("is_office", { _user_id: context.userId });
    if (!office) throw new Error("Forbidden");
    const { data: m } = await context.supabase.from("memberships").select("id,org_id,name,price,interval,clients(name,email,portal_token)").eq("id", data.membershipId).single();
    if (!m) throw new Error("Not found");
    const r = await (await integ()).createSubscriptionCheckout({
      ...membershipBilling(m.price, m.interval), name: `${m.name} membership`, email: m.clients?.email ?? null,
      successUrl: `${origin()}/portal/${m.clients?.portal_token}?member=1`, cancelUrl: `${origin()}/portal/${m.clients?.portal_token}`,
      metadata: { kind: "membership", membership_id: m.id },
    });
    if (!r.ok) return { url: null, reason: r.reason === "not_configured" ? "Card payments are not switched on yet — add your Stripe keys." : r.reason };
    if (m.clients?.email) {
      const db = await admin();
      await db.from("message_log").insert({ channel: "email", template_key: "membership_billing", to_addr: m.clients.email, subject: "Set up your membership payments", body: `Hi ${m.clients.name}, set up automatic payments for your ${m.name} membership here: ${r.url}`, status: "queued", org_id: m.org_id });
    }
    return { url: r.url, reason: null };
  });

/** Client updates their own contact details, contact preference, marketing choice, or adds a site. */
export const hubUpdateDetails = createServerFn({ method: "POST" })
  .inputValidator((d: { portalToken: string; phone?: string; email?: string; preferred_contact?: string; marketing_opt_out?: boolean; new_site?: string }) =>
    z.object({ portalToken, phone: z.string().trim().max(30).optional(), email: z.string().trim().email().max(200).optional().or(z.literal("")), preferred_contact: z.enum(["sms", "email", "phone", ""]).optional(), marketing_opt_out: z.boolean().optional(), new_site: z.string().trim().min(5).max(300).optional() }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: c } = await db.from("clients").select("id,org_id").eq("portal_token", data.portalToken).maybeSingle();
    if (!c) throw new Error("Not found");
    const patch: { phone?: string | null; email?: string; preferred_contact?: string | null; marketing_opt_out?: boolean } = {};
    if (data.phone !== undefined) patch["phone"] = data.phone || null;
    if (data.email) patch["email"] = data.email;
    if (data.preferred_contact !== undefined) patch["preferred_contact"] = data.preferred_contact || null;
    if (data.marketing_opt_out !== undefined) patch["marketing_opt_out"] = data.marketing_opt_out;
    if (Object.keys(patch).length) await db.from("clients").update(patch).eq("id", c.id);
    if (data.new_site) await db.from("client_sites").insert({ client_id: c.id, org_id: c.org_id, address: data.new_site, label: "Added by client" });
    return { ok: true };
  });
