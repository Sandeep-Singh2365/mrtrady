/** Schedule, routes, dispatch map and asset scanning reads/writes. */
import { startOfDay, endOfDay } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { JOB_SELECT } from "@/lib/data";

export const scheduleRepo = {
  calendarJobs: (start: Date, end: Date) => supabase.from("jobs").select("id, job_no, title, status, assigned_to, scheduled_start, scheduled_end, clients(name)").not("status", "in", "(cancelled,paid)").or(`scheduled_start.is.null,and(scheduled_start.lt.${end.toISOString()},scheduled_end.gte.${start.toISOString()}),and(scheduled_start.gte.${start.toISOString()},scheduled_start.lt.${end.toISOString()})`).order("scheduled_start"),
  myJobs: (userId: string) => supabase.from("jobs").select(JOB_SELECT).eq("assigned_to", userId).order("scheduled_start"),
  siteCoords: (siteIds: string[]) => supabase.from("client_sites").select("id,address,lat,lng").in("id", siteIds),
  recentStaffLocations: () => supabase.from("staff_locations").select("user_id,lat,lng,recorded_at,profiles(full_name,color)").gte("recorded_at", new Date(Date.now() - 12 * 3600000).toISOString()).order("recorded_at", { ascending: false }),
  dayRoute: (userId: string, d: Date) => supabase.from("jobs").select("id,job_no,title,scheduled_start,route_order,clients(name),client_sites(id,address,lat,lng)").eq("assigned_to", userId).gte("scheduled_start", startOfDay(d).toISOString()).lte("scheduled_start", endOfDay(d).toISOString()),
  setRouteOrder: (id: string, idx: number) => supabase.from("jobs").update({ route_order: idx }).eq("id", id),
  assetByCode: (c: string) => supabase.from("client_assets").select("*, clients(name)").or(`barcode.eq.${c},serial.eq.${c},id.eq.${/^[0-9a-f-]{36}$/i.test(c) ? c : "00000000-0000-0000-0000-000000000000"}`).maybeSingle(),
  linkAssetCode: (code: string, serial: string) => supabase.from("client_assets").update({ barcode: code }, { count: "exact" }).eq("serial", serial),
};
