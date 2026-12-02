import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";

export const timesheetsRepo = {
  async open(userId: string) {
    return (await supabase.from("timesheets").select("*").eq("user_id", userId).is("clock_out", null).order("clock_in", { ascending: false }).limit(1)).data?.[0] ?? null;
  },
  async clock(userId: string, openId: string | null, kind = "work") {
    const r = openId ? await supabase.from("timesheets").update({ clock_out: new Date().toISOString() }).eq("id", openId) : await supabase.from("timesheets").insert({ user_id: userId, kind });
    if (r.error) throw new Error(r.error.message);
  },
  addBreak: async (id: string, minutes: number) => unwrap(await supabase.from("timesheets").update({ break_minutes: minutes }).eq("id", id)),
};
