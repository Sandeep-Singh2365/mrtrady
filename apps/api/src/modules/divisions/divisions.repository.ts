// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/divisions.ts
import { unwrap } from "@mrtrady/domain/results";
import { db } from "../../data-access/request-db";

export const divisionsRepo = {
 active: async () => unwrap(await db.from("divisions").select("*").eq("active", true).order("name")),
};
