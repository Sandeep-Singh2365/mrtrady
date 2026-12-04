// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/projects.ts
import { unwrap } from "@mrtrady/domain/results";
import { clientsRepo } from "../clients/clients.repository";
import { db } from "../../data-access/request-db";

export const projectsRepo = {
  async list(from: number, to: number, search: string) {
    let q = db.from("projects").select("*, project_stages(*), progress_claims(*)", { count: "exact" }).order("created_at", { ascending: false }).order("id").range(from, to);
    if (search) q = q.ilike("name", `%${search.replace(/[%(),]/g, " ")}%`);
    const r = await q;
    const rows = unwrap(r);
    const names = await clientsRepo.names(rows.map((p) => p.client_id).filter((id): id is string => !!id));
    return { rows: rows.map((p) => ({ ...p, clients: { name: names[p.client_id ?? ""] ?? "—" } })), total: r.count ?? 0 };
  },
  stages: async (projectId: string) => await db.from("project_stages").select("*").eq("project_id", projectId).order("sort").order("id"),
  tasks: async (projectId: string) => await db.from("project_tasks").select("*").eq("project_id", projectId).order("start_date").order("id"),
  claims: async (projectId: string) => await db.from("progress_claims").select("*").eq("project_id", projectId).order("claim_no"),
  async create(values: { name: string; client_id: string; contract_value: number; retention_pct: number }) {
    const r = await db.from("projects").insert(values).select("id").single();
    return unwrap(r);
  },
  remove: async (id: string) => unwrap(await db.from("projects").delete().eq("id", id)),
  removeStage: async (id: string) => unwrap(await db.from("project_stages").delete().eq("id", id)),
};
