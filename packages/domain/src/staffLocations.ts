// Shared staffLocations types and rules (API repository + web app).
import { unwrap } from "./results";

export type LivePosition = { user_id: string; full_name: string | null; color: string | null; lat: number; lng: number; recorded_at: string; status: string | null; job_id: string | null; job_no: number | null; job_title: string | null };
