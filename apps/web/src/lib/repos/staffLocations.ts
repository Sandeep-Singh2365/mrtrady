import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";

export type LivePosition = { user_id: string; full_name: string | null; color: string | null; lat: number; lng: number; recorded_at: string; status: string | null; job_id: string | null; job_no: number | null; job_title: string | null };

export const staffLocationsRepo = {
  /** Latest point per technician in the last 12 hours, with the job they're on. */
  async latest(): Promise<(LivePosition & { profiles: { full_name: string | null; color: string | null } })[]> {
    const rows = (unwrap(await supabase.rpc("staff_live_positions")) ?? []) as LivePosition[];
    return rows.map((r) => ({ ...r, profiles: { full_name: r.full_name, color: r.color } }));
  },
};
