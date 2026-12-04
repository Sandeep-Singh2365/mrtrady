// Shared workflows types and rules (API repository + web app).
import { unwrap } from "./results";
import type { Json } from "./database.types";

export type DocumentLine = {
  description: string;
  qty: number;
  unit_price?: number;
  unit_cost?: number;
  item_id?: string | null;
  option_name?: string | null;
  optional?: boolean;
  selected?: boolean;
};
