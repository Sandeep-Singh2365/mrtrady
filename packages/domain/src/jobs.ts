// Shared jobs types and rules (API repository + web app).
import { JOB_SELECT, unwrap } from "./results";

export const OPEN_STATUSES = ["quote", "work_order", "in_progress", "completed"] as const;
export const UNSCHEDULED_LIMIT = 200;
export type JobOption = { id: string; job_no: number | null; title: string };
