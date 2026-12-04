import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Star } from "lucide-react";
import { itemsRepo, type PriceItem } from "@/lib/repos/items";
import { keys } from "@/lib/queryKeys";
import { money } from "@mrtrady/domain/money";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

/** Search the price book, tap a favourite, or add a one-off custom service. */
export function ServicePicker({ onPick, showPrices = true }: { onPick: (line: { item_id: string | null; description: string; unit_price: number; cost_price: number }) => void; showPrices?: boolean }) {
  const [q, setQ] = useState("");
  const [custom, setCustom] = useState({ name: "", price: "" });
  const { data: favs = [] } = useQuery({ queryKey: [keys.items, "favourites"], queryFn: () => itemsRepo.favourites() });
  const { data: found = [] } = useQuery({ queryKey: [keys.items, "pick", q], queryFn: () => itemsRepo.search(q), enabled: q.trim().length > 0 });
  const pick = (i: PriceItem) => { onPick({ item_id: i.id, description: i.name, unit_price: Number(i.unit_price), cost_price: Number(i.cost_price) }); setQ(""); };
  return (
    <div className="space-y-2">
      {favs.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {favs.map((i) => (
            <button key={i.id} type="button" onClick={() => pick(i)} className="inline-flex min-h-9 items-center gap-1 rounded-full border bg-background px-3 text-xs hover:bg-accent">
              <Star className="h-3 w-3 shrink-0 fill-current text-warning" />{i.name}{showPrices && <span className="text-muted-foreground">{money(i.unit_price)}</span>}
            </button>
          ))}
        </div>
      )}
      <div className="relative">
        <Input aria-label="Search services" placeholder="Search services & items…" value={q} onChange={(e) => setQ(e.target.value)} />
        {q.trim() && (
          <div className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border bg-popover shadow-md">
            {found.map((i) => (
              <button key={i.id} type="button" onClick={() => pick(i)} className="flex w-full min-h-11 items-center justify-between gap-2 px-3 text-left text-sm hover:bg-accent">
                <span className="min-w-0 truncate">{i.name}</span>{showPrices && <span className="shrink-0 text-muted-foreground">{money(i.unit_price)}</span>}
              </button>
            ))}
            <button type="button" onClick={() => { onPick({ item_id: null, description: q.trim(), unit_price: 0, cost_price: 0 }); setQ(""); }} className="flex w-full min-h-11 items-center gap-2 border-t px-3 text-left text-sm text-primary hover:bg-accent">
              <Plus className="h-4 w-4 shrink-0" /> Add “{q.trim()}” as a custom service
            </button>
          </div>
        )}
      </div>
      {showPrices && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">Custom service with price</summary>
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_6.5rem_auto] gap-2">
            <Input aria-label="Custom service name" placeholder="Service" value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} />
            <Input aria-label="Custom service price" type="number" step="0.01" min="0" placeholder="Price" value={custom.price} onChange={(e) => setCustom({ ...custom, price: e.target.value })} />
            <Button type="button" variant="outline" disabled={!custom.name.trim()} onClick={() => { onPick({ item_id: null, description: custom.name.trim(), unit_price: Number(custom.price || 0), cost_price: 0 }); setCustom({ name: "", price: "" }); }}>Add</Button>
          </div>
        </details>
      )}
    </div>
  );
}
