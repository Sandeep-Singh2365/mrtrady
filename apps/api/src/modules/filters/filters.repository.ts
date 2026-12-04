// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/filters.ts
import { unwrap } from "@mrtrady/domain/results";
import type { Json } from "@mrtrady/domain/database.types";
import { db } from "../../data-access/request-db";

export const filtersRepo = {
  list: async (list: string) => unwrap(await db.from("saved_filters").select("*").eq("list", list).order("created_at")),
  create: async (list: string, name: string, params: Record<string, unknown>) => unwrap(await db.from("saved_filters").insert({ list, name, params: params as Json })),
  remove: async (id: string) => unwrap(await db.from("saved_filters").delete().eq("id", id)),
};
