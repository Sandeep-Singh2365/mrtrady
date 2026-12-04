// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/access.ts
import { unwrap } from "@mrtrady/domain/results";
import { db } from "../../data-access/request-db";

export const accessRepo = {
  customRoles: async () => unwrap(await db.from("custom_roles").select("*").order("name")),
  rename: async (id: string, name: string) => unwrap(await db.from("custom_roles").update({ name }).eq("id", id)),
};
