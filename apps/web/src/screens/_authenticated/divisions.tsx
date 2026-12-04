import { rows } from "@/lib/repos/rows";
import { businessRepo } from "@/lib/repos/business";
import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "@/lib/toast";
import type { TablesUpdate } from "@mrtrady/domain/database.types";
import { PageHeader } from "@/components/AppShell";
import { useMe } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/divisions")({
  head: () => ({ meta: [{ title: "Divisions & brands — Mr Trady" }] }),
  component: Divisions,
});

const FIELDS: [keyof TablesUpdate<"divisions">, string][] = [
  ["abn", "ABN"], ["email", "Email"], ["phone", "Phone"], ["quote_prefix", "Quote prefix"], ["invoice_prefix", "Invoice prefix"], ["payment_details", "Bank / payment details"],
];

function Divisions() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const { data: list = [] } = useQuery({ queryKey: [keys.divisions], queryFn: async () => (await businessRepo.divisions()).data ?? [] });
  const refresh = () => qc.invalidateQueries({ queryKey: [keys.divisions] });
  async function upd(id: string, p: TablesUpdate<"divisions">) {
    const { error } = await rows("divisions").update(id, p);
    if (error) toast.error(error.message); else refresh();
  }
  return (
    <>
      <PageHeader title="Divisions & brands" subtitle="Run several trading names inside one business — each with its own ABN, colours, numbering and bank details. Tag jobs, quotes and invoices with a division." />
      <div className="space-y-4 p-6">
        {me?.isOffice && (
          <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const { error } = await rows("divisions").insert({ name }); if (error) toast.error(error.message); else { setName(""); refresh(); } }}>
            <Input required placeholder="e.g. Smith Plumbing — Gas division" value={name} onChange={(e) => setName(e.target.value)} className="max-w-md" />
            <Button>Add division</Button>
          </form>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((d) => (
            <div key={d.id} className="space-y-2 rounded-lg border bg-card p-5" style={{ borderTopColor: d.brand_color ?? undefined, borderTopWidth: d.brand_color ? 4 : undefined }}>
              <div className="flex items-center gap-2">
                <Input defaultValue={d.name} onBlur={(e) => upd(d.id, { name: e.target.value })} className="font-semibold" />
                <input type="color" aria-label="Brand colour" defaultValue={d.brand_color ?? "#f97316"} onBlur={(e) => upd(d.id, { brand_color: e.target.value })} className="h-9 w-10 rounded border" />
              </div>
              {FIELDS.map(([k, label]) => (
                <label key={k} className="grid grid-cols-[8rem_1fr] items-center gap-2 text-sm"><span className="text-muted-foreground">{label}</span>
                  <Input defaultValue={(d[k as keyof typeof d] as string | null) ?? ""} onBlur={(e) => upd(d.id, { [k]: e.target.value || null })} /></label>
              ))}
              <div className="flex justify-between pt-1 text-xs">
                <button className="text-primary" onClick={() => upd(d.id, { active: !d.active })}>{d.active ? "Archive" : "Restore"}</button>
                {!d.active && <span className="text-muted-foreground">Archived</span>}
              </div>
            </div>
          ))}
          {list.length === 0 && <p className="text-muted-foreground">No divisions yet. Most businesses don't need them — add one when you trade under a second name.</p>}
        </div>
      </div>
    </>
  );
}
