// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/businessExport.ts
import { fetchAll } from "@mrtrady/domain/results";
import { db } from "../../data-access/request-db";
import { EXPORT_TABLES } from "@mrtrady/domain/businessExport";

export const businessExportRepo = {
  table: async (table: (typeof EXPORT_TABLES)[number]) => await fetchAll((a, b) => db.from(table as never).select("*").order("id" as never).range(a, b) as never, 200000),
};
