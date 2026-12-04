// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/staffLocations.ts
import { unwrap } from "@mrtrady/domain/results";
import { db } from "../../data-access/request-db";
import type { LivePosition } from "@mrtrady/domain/staffLocations";

export const staffLocationsRepo = {
  /** Latest point per technician in the last 12 hours, with the job they're on. */
  async latest(): Promise<(LivePosition & { profiles: { full_name: string | null; color: string | null } })[]> {
    const rows = (unwrap(await db.rpc("staff_live_positions")) ?? []) as LivePosition[];
    return rows.map((r) => ({ ...r, profiles: { full_name: r.full_name, color: r.color } }));
  },
};
