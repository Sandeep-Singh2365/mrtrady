import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Self-serve account deletion (required by Apple/Google). Owners must hand over or close their businesses first. */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { confirm: string }) => {
    if (d?.confirm !== "DELETE") throw new Error("Type DELETE to confirm");
    return d;
  })
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: owned } = await supabase.from("organization_members").select("org_id").eq("user_id", userId).eq("role", "owner").eq("active", true);
    if (owned?.length) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      for (const o of owned) {
        const { count } = await supabaseAdmin.from("organization_members").select("user_id", { count: "exact", head: true }).eq("org_id", o.org_id).eq("role", "owner").eq("active", true).neq("user_id", userId);
        if (!count) throw new Error("You own a business with no other owner. Make someone else an owner, or ask support to close the business, before deleting your account.");
      }
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("organization_members").update({ active: false }).eq("user_id", userId);
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
