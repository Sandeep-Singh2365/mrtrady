import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";

export const notificationsRepo = {
  latest: async () => unwrap(await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(30)),
  announcements: async () => unwrap(await supabase.from("announcements").select("id,title,body").eq("active", true).order("created_at", { ascending: false }).limit(1)),
  async markRead(ids: string[]) { if (ids.length) unwrap(await supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids)); },
  async stopSupportAccess(orgId: string) { unwrap(await supabase.rpc("platform_support_access", { _org: orgId, _on: false })); },
};
