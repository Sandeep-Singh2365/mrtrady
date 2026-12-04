// Custom fields repository: definitions and saving values on any record type.
// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/customFields.ts
import { db } from "../../data-access/request-db";
import type { Entity } from "@mrtrady/domain/customFields";
import { CUSTOM_FIELD_TABLE, CUSTOM_FIELD_ENTITIES } from "@mrtrady/domain/customFields";

export const customFieldsRepo = {
  async defs(entity: Entity) {
    const { data, error } = await db.from("custom_field_defs").select("*").eq("entity", entity).order("sort");
    if (error) throw new Error(error.message);
    return data ?? [];
  },
  async saveValue(entity: Entity, id: string, current: Record<string, unknown>, key: string, val: unknown) {
    const { error } = await db.from(CUSTOM_FIELD_TABLE[entity]).update({ custom_values: { ...current, [key]: val } } as never).eq("id", id);
    if (error) throw new Error(error.message);
  },
};
