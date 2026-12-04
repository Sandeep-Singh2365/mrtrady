// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/diagrams.ts
import { unwrap } from "@mrtrady/domain/results";
import type { Json } from "@mrtrady/domain/database.types";
import { db } from "../../data-access/request-db";

export const diagramsRepo = {
  forJob: async (jobId: string) => unwrap(await db.from("site_diagrams").select("*").eq("job_id", jobId).order("created_at")),
  create: async (jobId: string, title: string) => unwrap(await db.from("site_diagrams").insert({ job_id: jobId, title }).select("id").single()),
  rename: async (id: string, title: string) => unwrap(await db.from("site_diagrams").update({ title }).eq("id", id)),
  remove: async (id: string) => unwrap(await db.from("site_diagrams").delete().eq("id", id)),
  save: async (id: string, data: unknown) => unwrap(await db.from("site_diagrams").update({ data: data as Json, updated_at: new Date().toISOString() }).eq("id", id)),
};
