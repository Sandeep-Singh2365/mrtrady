import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/lib/toast";
import { keys } from "@/lib/queryKeys";
import { customFieldsRepo, CUSTOM_FIELD_ENTITIES, type Entity } from "@/lib/repos/customFields";
import { fieldType } from "@/lib/fieldTypes";

export { CUSTOM_FIELD_ENTITIES, type Entity };

const useDefs = (entity: Entity) => useQuery({ queryKey: [keys.customFieldDefs, entity], queryFn: () => customFieldsRepo.defs(entity) }).data ?? [];

/** The business's own extra fields (set up in Customise), shown and saved on a record. Hidden when none exist. */
export function CustomFields({ entity, id, values }: { entity: Entity; id: string; values: Record<string, unknown> | null | undefined }) {
  const qc = useQueryClient();
  const defs = useDefs(entity);
  if (!defs.length) return null;
  const v = values ?? {};
  const save = async (key: string, val: unknown) => {
    try {
      await customFieldsRepo.saveValue(entity, id, v, key, val);
      // Only the record that changed (and its lists) need refreshing.
      qc.invalidateQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes(id) });
    } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {defs.map((d) => (
        <label key={d.id} className="space-y-1 text-xs text-muted-foreground">
          {d.label}{d.required ? " *" : ""}
          {fieldType(d.field_type).edit({ def: d, value: v[d.key], onSave: (val) => save(d.key, val) })}
        </label>
      ))}
    </div>
  );
}

/** Read-only list of custom fields marked "show on PDF", for printed quotes and invoices. */
export function CustomFieldsPrint({ entity, values }: { entity: Entity; values: Record<string, unknown> | null | undefined }) {
  const defs = useDefs(entity);
  const shown = defs.filter((d) => d.show_on_pdf && values?.[d.key] !== undefined && values?.[d.key] !== "");
  if (!shown.length) return null;
  return <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">{shown.map((d) => <div key={d.id} className="contents"><dt className="text-muted-foreground">{d.label}</dt><dd>{fieldType(d.field_type).display(values?.[d.key])}</dd></div>)}</dl>;
}
