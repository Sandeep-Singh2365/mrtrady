import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { filtersRepo } from "@/lib/repos/filters";
import { keys } from "@/lib/queryKeys";

type Params = Record<string, string | boolean | undefined>;
export function SavedFilters({ list, current, onApply }: { list: string; current: Params; onApply: (p: Params) => void }) {
  const qc = useQueryClient(); const key = [keys.savedFilters, list] as const;
  const { data = [] } = useQuery({ queryKey: key, queryFn: () => filtersRepo.list(list) });
  const active = Object.values(current).some((v) => v !== undefined && v !== "" && v !== false);
  async function save() {
    const name = prompt("Name this filter"); if (!name?.trim()) return;
    const clean = Object.fromEntries(Object.entries(current).filter(([, v]) => v !== undefined && v !== ""));
    try { await filtersRepo.create(list, name.trim(), clean); qc.invalidateQueries({ queryKey: key }); } catch (e) { toast.error((e as Error).message); }
  }
  async function remove(id: string) { try { await filtersRepo.remove(id); qc.invalidateQueries({ queryKey: key }); } catch (e) { toast.error((e as Error).message); } }
  return <div className="flex flex-wrap items-center gap-1.5">{data.map((f) => <span key={f.id} className="inline-flex items-center rounded-full border bg-card text-xs"><button className="px-2.5 py-1 hover:text-primary" onClick={() => onApply(f.params as Params)}>{f.name}</button><button aria-label={`Delete ${f.name}`} className="pr-2 opacity-60 hover:opacity-100" onClick={() => remove(f.id)}><X className="h-3 w-3" /></button></span>)}{active && <button onClick={save} className="inline-flex items-center gap-1 rounded-full border border-dashed px-2.5 py-1 text-xs text-muted-foreground hover:text-primary"><Bookmark className="h-3 w-3" /> Save filter</button>}</div>;
}
