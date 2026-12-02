// Staff compliance (licences, medical cards) and setup progress counts.
import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";

const count = async (q: PromiseLike<{ count: number | null; error: { message: string } | null }>) => { const r = await q; if (r.error) throw new Error(r.error.message); return r.count ?? 0; };

export const complianceRepo = {
  /** Licences expiring in the next `days` days (or already expired), with staff names. */
  expiring: async (days = 30) => {
    const to = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    return unwrap(await supabase.from("staff_licences").select("id,kind,licence_no,expires_on,user_id").lte("expires_on", to).order("expires_on").limit(50));
  },
  async setupProgress() {
    const [clients, jobs, staff, invoices, settings, items] = await Promise.all([
      count(supabase.from("clients").select("id", { count: "exact", head: true })),
      count(supabase.from("jobs").select("id", { count: "exact", head: true })),
      count(supabase.from("organization_members").select("user_id", { count: "exact", head: true }).eq("support", false)),
      count(supabase.from("invoices").select("id", { count: "exact", head: true })),
      supabase.from("business_settings").select("abn,phone,payment_details,bsb,account_no,payid,logo_url").maybeSingle(),
      count(supabase.from("items").select("id", { count: "exact", head: true })),
    ]);
    const s = settings.data;
    return { business: !!(s?.abn && s.phone), logo: !!s?.logo_url, payments: !!(s?.payment_details || (s?.bsb && s.account_no) || s?.payid), items, clients, jobs, staff, invoices };
  },
};
