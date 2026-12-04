import { procedure } from "../../rpc/procedure";

/** Self-serve account deletion (required by Apple/Google). Owners must hand over or close their businesses first. */
export const deleteMyAccount = procedure({ access: "user", input: (d: { confirm: string }) => {
    if (d?.confirm !== "DELETE") throw new Error("Type DELETE to confirm");
    return d;
  } }, async ({ context }) => {
    const { db, userId } = context;
    const { data: owned } = await db.from("organization_members").select("org_id").eq("user_id", userId).eq("role", "owner").eq("active", true);
    if (owned?.length) {
      const { adminDb } = await import("../../data-access/rest-client");
      for (const o of owned) {
        const { count } = await adminDb.from("organization_members").select("user_id", { count: "exact", head: true }).eq("org_id", o.org_id).eq("role", "owner").eq("active", true).neq("user_id", userId);
        if (!count) throw new Error("You own a business with no other owner. Make someone else an owner, or ask support to close the business, before deleting your account.");
      }
    }
    const { adminDb } = await import("../../data-access/rest-client");
    await adminDb.from("organization_members").update({ active: false }).eq("user_id", userId);
    const { error } = await adminDb.auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
