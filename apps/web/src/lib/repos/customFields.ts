// Custom fields repository: definitions and saving values on any record type.
import { supabase } from "@/integrations/supabase/client";

export type Entity = "job" | "client" | "quote" | "invoice" | "asset" | "site" | "supplier" | "project" | "staff" | "item" | "subcontractor_bill";
export const CUSTOM_FIELD_TABLE = { job: "jobs", client: "clients", quote: "quotes", invoice: "invoices", asset: "client_assets", site: "client_sites", supplier: "suppliers", project: "projects", staff: "profiles", item: "items", subcontractor_bill: "subcontractor_bills" } as const;
export const CUSTOM_FIELD_ENTITIES = Object.keys(CUSTOM_FIELD_TABLE) as Entity[];

export const customFieldsRepo = {
  async defs(entity: Entity) {
    const { data, error } = await supabase.from("custom_field_defs").select("*").eq("entity", entity).order("sort");
    if (error) throw new Error(error.message);
    return data ?? [];
  },
  async saveValue(entity: Entity, id: string, current: Record<string, unknown>, key: string, val: unknown) {
    const { error } = await supabase.from(CUSTOM_FIELD_TABLE[entity]).update({ custom_values: { ...current, [key]: val } } as never).eq("id", id);
    if (error) throw new Error(error.message);
  },
};
