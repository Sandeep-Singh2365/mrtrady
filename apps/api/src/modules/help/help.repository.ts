// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/help.ts
import { unwrap } from "@mrtrady/domain/results";
import { db } from "../../data-access/request-db";

export const helpRepo = {
 articles: async () => unwrap(await db.from("help_articles").select("*").order("category").order("sort")),
};
