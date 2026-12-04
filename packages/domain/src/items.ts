// Shared items types and rules (API repository + web app).
import { unwrap } from "./results";

export type PriceItem = { id: string; name: string; description: string | null; unit_price: number; cost_price: number; kind: string; sku: string | null; is_favourite?: boolean; duration_minutes?: number | null };
