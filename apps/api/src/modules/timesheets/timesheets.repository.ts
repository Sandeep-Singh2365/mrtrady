// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/timesheets.ts
import { unwrap } from "@mrtrady/domain/results";
import { db } from "../../data-access/request-db";

export const timesheetsRepo = {
  async open(userId: string) {
    return (await db.from("timesheets").select("*").eq("user_id", userId).is("clock_out", null).order("clock_in", { ascending: false }).limit(1)).data?.[0] ?? null;
  },
  async clock(userId: string, openId: string | null, kind = "work") {
    const r = openId ? await db.from("timesheets").update({ clock_out: new Date().toISOString() }).eq("id", openId) : await db.from("timesheets").insert({ user_id: userId, kind });
    if (r.error) throw new Error(r.error.message);
  },
  addBreak: async (id: string, minutes: number) => unwrap(await db.from("timesheets").update({ break_minutes: minutes }).eq("id", id)),
};
