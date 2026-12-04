// Shared subcontractors types and rules (API repository + web app).
import { readPage } from "./paging";
import { unwrap } from "./results";
import type { Tables } from "./database.types";

export type SubcontractorBillRow = Tables<"subcontractor_bills"> & {
  jobs: { job_no: number | null; title: string } | null;
  profiles: { full_name: string | null } | null;
};
