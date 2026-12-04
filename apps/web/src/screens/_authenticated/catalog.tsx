import { rows } from "@/lib/repos/rows";
import { businessRepo } from "@/lib/repos/business";
import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { Del, QuickAdd } from "@/components/Kit";
import { unwrap } from "@/lib/data";
import { useMe } from "@/lib/auth";
import { money } from "@mrtrady/domain/money";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/catalog")({
  head: () => ({ meta: [{ title: "Price book — Mr Trady" }] }),
  component: Catalog,
});

function Catalog() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const [cat, setCat] = useState<string | null>(null);
  const { data = [] } = useQuery({ queryKey: [keys.catalog], queryFn: async () => unwrap(await businessRepo.catalog()) });
  const cats = [...new Set(data.map((p) => p.category ?? "General"))];
  const shown = data.filter((p) => !cat || (p.category ?? "General") === cat);
  return (
    <>
      <PageHeader title="Price book" subtitle="Show clients fixed-price packages with photos on your tablet." />
      <div className="space-y-4 p-6">
        {me?.isOffice && <QuickAdd fields={[["name", "Package"], ["category", "Category"], ["tier", "Tier", [["Good", "Good"], ["Better", "Better"], ["Best", "Best"]]], ["price", "Price", "number"], ["image_url", "Photo link"], ["description", "What's included"]]}
          onAdd={async (r) => { const { error } = await rows("catalog_packages").insert({ name: r.name!, category: r.category, tier: r.tier, price: Number(r.price ?? 0), image_url: r.image_url, description: r.description }); if (error) toast.error(error.message); qc.invalidateQueries({ queryKey: [keys.catalog] }); }} />}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={cat ? "outline" : "default"} onClick={() => setCat(null)}>All</Button>
          {cats.map((c) => <Button key={c} size="sm" variant={cat === c ? "default" : "outline"} onClick={() => setCat(c)}>{c}</Button>)}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((p) => (
            <div key={p.id} className="overflow-hidden rounded-xl border bg-card">
              {p.image_url ? <img src={p.image_url} alt={p.name} className="h-44 w-full object-cover" /> : <div className="flex h-44 items-center justify-center bg-muted font-display text-3xl font-bold text-muted-foreground">{p.tier ?? p.name.slice(0, 1)}</div>}
              <div className="space-y-2 p-4">
                <div className="flex items-start justify-between"><div><p className="text-xs uppercase text-muted-foreground">{p.category}{p.tier ? ` · ${p.tier}` : ""}</p><h3 className="font-semibold">{p.name}</h3></div>{me?.isOffice && <Del onClick={async () => { await rows("catalog_packages").remove(p.id); qc.invalidateQueries({ queryKey: [keys.catalog] }); }} />}</div>
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">{p.description}</p>
                <p className="font-display text-2xl font-bold">{money(p.price)}</p>
              </div>
            </div>
          ))}
          {!shown.length && <p className="text-muted-foreground">No packages yet.</p>}
        </div>
      </div>
    </>
  );
}
