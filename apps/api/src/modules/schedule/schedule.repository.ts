/** Schedule, routes, dispatch map and asset scanning reads/writes. */
// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/schedule.ts
import { startOfDay, endOfDay } from "date-fns";
import { JOB_SELECT } from "@mrtrady/domain/results";
import { db, userTime } from "../../data-access/request-db";

export const scheduleRepo = {
  calendarJobs: async (start: Date, end: Date) => await db.from("jobs").select("id, job_no, title, status, assigned_to, scheduled_start, scheduled_end, clients(name)").not("status", "in", "(cancelled,paid)").or(`scheduled_start.is.null,and(scheduled_start.lt.${end.toISOString()},scheduled_end.gte.${start.toISOString()}),and(scheduled_start.gte.${start.toISOString()},scheduled_start.lt.${end.toISOString()})`).order("scheduled_start"),
  myJobs: async (userId: string) => await db.from("jobs").select(JOB_SELECT).eq("assigned_to", userId).order("scheduled_start"),
  siteCoords: async (siteIds: string[]) => await db.from("client_sites").select("id,address,lat,lng").in("id", siteIds),
  recentStaffLocations: async () => await db.from("staff_locations").select("user_id,lat,lng,recorded_at,profiles(full_name,color)").gte("recorded_at", new Date(Date.now() - 12 * 3600000).toISOString()).order("recorded_at", { ascending: false }),
  dayRoute: async (userId: string, d: Date) => await db.from("jobs").select("id,job_no,title,scheduled_start,route_order,clients(name),client_sites(id,address,lat,lng)").eq("assigned_to", userId).gte("scheduled_start", startOfDay(userTime(d)).toISOString()).lte("scheduled_start", endOfDay(userTime(d)).toISOString()),
  setRouteOrder: async (id: string, idx: number) => await db.from("jobs").update({ route_order: idx }).eq("id", id),
  assetByCode: async (c: string) => await db.from("client_assets").select("*, clients(name)").or(`barcode.eq.${c},serial.eq.${c},id.eq.${/^[0-9a-f-]{36}$/i.test(c) ? c : "00000000-0000-0000-0000-000000000000"}`).maybeSingle(),
  linkAssetCode: async (code: string, serial: string) => await db.from("client_assets").update({ barcode: code }, { count: "exact" }).eq("serial", serial),
};
