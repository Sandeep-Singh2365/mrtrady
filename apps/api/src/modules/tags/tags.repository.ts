// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/tags.ts
import { unwrap } from "@mrtrady/domain/results";
import { db } from "../../data-access/request-db";

export const tagsRepo = {
  list: async () => unwrap(await db.from("tags").select("*").order("name")),
  create: async (name: string, color: string) => unwrap(await db.from("tags").insert({ name, color }).select("id").single()),
  setColor: async (id: string, color: string) => unwrap(await db.from("tags").update({ color }).eq("id", id)),
  remove: async (id: string) => unwrap(await db.from("tags").delete().eq("id", id)),
};
