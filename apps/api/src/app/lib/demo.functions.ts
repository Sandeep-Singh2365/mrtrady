import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Platform owner only: delete and rebuild every demo business. */
export const resetDemoData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("is_platform_admin");
    if (!isAdmin) throw new Error("Only the platform owner can reset demo data");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { seedDemo } = await import("./demo-seed.server");
    return await seedDemo(supabaseAdmin as never);
  });

const DEMO_OWNER_EMAIL = "owner@demo.mrtrady.com.au";
const DEMO_ORG_SLUG = "demo-business";

/** One-click evaluator sign-in: each visitor gets their own fresh demo business (deleted after 7 days). */
export const startDemoSession = createServerFn({ method: "POST" }).handler(async () => {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: ps } = await db.from("platform_settings").select("demo_login_enabled").maybeSingle();
  if (ps && ps.demo_login_enabled === false) return { ok: false as const, error: "The demo is switched off." };
  // Abuse guard: at most 40 new private demos per hour across everyone.
  const { count } = await db.from("organizations").select("id", { count: "exact", head: true }).not("demo_expires_at", "is", null).gte("created_at", new Date(Date.now() - 3600000).toISOString());
  let email = DEMO_OWNER_EMAIL;
  let orgId: string | null = null;
  if ((count ?? 0) < 40) {
    try { const { createEvaluatorDemo } = await import("./demo-eval.server"); const r = await createEvaluatorDemo(db); email = r.email; orgId = r.orgId; }
    catch (e) { console.error("private demo failed", e); }
  }
  if (!orgId) {
    // Fallback: the shared demo business.
    const { data: org } = await db.from("organizations").select("id").eq("is_demo", true).eq("slug", DEMO_ORG_SLUG).maybeSingle();
    const { data: prof } = await db.from("profiles").select("id").eq("email", DEMO_OWNER_EMAIL).maybeSingle();
    if (!prof) return { ok: false as const, error: "The demo business isn't set up yet." };
    orgId = org?.id ?? null;
  }
  const { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.hashed_token) return { ok: false as const, error: "Couldn't start the demo. Try again." };
  return { ok: true as const, tokenHash: data.properties.hashed_token, orgId };
});
