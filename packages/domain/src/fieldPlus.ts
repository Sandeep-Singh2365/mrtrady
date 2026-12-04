// Shared fieldPlus types and rules (API repository + web app).
import type { TablesInsert, TablesUpdate } from "./database.types";
import { unwrap } from "./results";

export type SearchHit = { kind: "client" | "site" | "job" | "quote" | "invoice"; id: string; label: string; sub: string | null };
export type DiaryItem = { kind: string; ref_id: string; at: string; user_id: string | null; title: string; body: string | null; path: string | null; meta: Record<string, unknown> };
