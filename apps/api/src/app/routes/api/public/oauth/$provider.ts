import { createFileRoute } from "@tanstack/react-router";

// Return address after a business signs in to Xero / MYOB / QuickBooks / Stripe / Square.
// Trust comes from the signed, 10-minute, single-use "state" created when that business's admin pressed Connect.
export const Route = createFileRoute("/api/public/oauth/$provider")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const url = new URL(request.url);
        const back = (msg: string) => Response.redirect(`${url.origin}/integrations?result=${encodeURIComponent(msg)}`, 302);
        const c = await import("@/lib/connect.server");
        const st = await c.readState(url.searchParams.get("state") ?? "");
        if (!st || st.provider !== params.provider) return back("That sign-in link expired. Please try Connect again.");
        if (url.searchParams.get("error")) return back(`${params.provider} sign-in was cancelled.`);
        const code = url.searchParams.get("code");
        if (!code) return back("No sign-in code came back.");
        try {
          const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
          // Each link works once.
          const { error: used } = await db.from("oauth_state_used").insert({ sig: st.sig });
          if (used) return back("That sign-in link was already used. Please try Connect again.");
          // The person who started it must still be an active owner/admin of that business.
          const { data: m } = await db.from("organization_members").select("role").eq("org_id", st.orgId).eq("user_id", st.userId).eq("active", true).maybeSingle();
          if (!m || !["owner", "admin"].includes(m.role)) return back("Only an owner or admin can connect this.");
          const extra: Record<string, string> = {};
          const realm = url.searchParams.get("realmId");
          if (realm) extra["realmId"] = realm;
          const tok = await c.exchangeCode(st.provider, code, `${url.origin}/api/public/oauth/${st.provider}`, extra);
          if (c.PROVIDERS[st.provider].kind === "payments") {
            const ref = st.provider === "stripe" ? String(tok["stripe_user_id"]) : String(tok["merchant_id"]);
            await db.from("payment_accounts").upsert({ org_id: st.orgId, provider: st.provider, status: "connected", account_ref: ref, display_name: ref, token_enc: await c.seal(tok) }, { onConflict: "org_id,provider" });
          } else {
            const { discoverTenant } = await import("@/lib/accounting-sync.server");
            const t = await discoverTenant(st.provider, tok);
            const row = { org_id: st.orgId, provider: st.provider, status: "connected", tenant_ref: t.ref, tenant_name: t.name, token_enc: await c.seal(tok), last_error: null };
            const { data: existing } = await db.from("integration_connections").select("id").eq("org_id", st.orgId).eq("provider", st.provider).maybeSingle();
            if (existing) await db.from("integration_connections").update(row).eq("id", existing.id);
            else await db.from("integration_connections").insert(row);
          }
          return back(`${st.provider} connected.`);
        } catch (e) {
          console.error(e);
          return back((e as Error).message.slice(0, 200));
        }
      },
    },
  },
});
