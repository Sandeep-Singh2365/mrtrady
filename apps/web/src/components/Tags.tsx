import { keys } from "@/lib/queryKeys";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { X } from "lucide-react";
import { normalizeTags } from "@mrtrady/domain/phase5b";
import { tagsRepo } from "@/lib/repos/tags";
import { toast } from "@/lib/toast";

export const TAG_COLORS = ["#f97316", "#ef4444", "#eab308", "#22c55e", "#0ea5e9", "#6366f1", "#a855f7", "#64748b"];
export function useTags() { return useQuery({ queryKey: [keys.tags], queryFn: tagsRepo.list }); }
export function TagChips({ tags }: { tags: string[] | null | undefined }) {
  const { data: all = [] } = useTags(); if (!tags?.length) return null;
  return <span className="inline-flex flex-wrap gap-1">{tags.map((t) => { const c = all.find((x) => x.name.toLowerCase() === t.toLowerCase())?.color ?? "#64748b"; return <span key={t} className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: `${c}22`, color: c, border: `1px solid ${c}66` }}>{t}</span>; })}</span>;
}
export function TagPicker({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  const { data: all = [] } = useTags(); const qc = useQueryClient(); const [text, setText] = useState("");
  async function add(name: string) {
    const n = name.trim(); if (!n) return;
    try { if (!all.some((t) => t.name.toLowerCase() === n.toLowerCase())) { await tagsRepo.create(n, TAG_COLORS[all.length % TAG_COLORS.length]!); qc.invalidateQueries({ queryKey: [keys.tags] }); } onChange(normalizeTags([...value, n])); setText(""); }
    catch (e) { toast.error((e as Error).message); }
  }
  return <div className="space-y-2"><div className="flex flex-wrap gap-1">{value.map((t) => <button key={t} type="button" onClick={() => onChange(value.filter((x) => x !== t))} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs"><TagChips tags={[t]} /> <X className="h-3 w-3" /></button>)}</div><div className="flex gap-1"><input list="tag-options" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(text); } }} placeholder="Add tag…" className="h-8 flex-1 rounded-md border bg-background px-2 text-sm" /><datalist id="tag-options">{all.map((t) => <option key={t.id} value={t.name} />)}</datalist><button type="button" className="rounded-md border px-2 text-sm" onClick={() => add(text)}>Add</button></div></div>;
}
export function TagFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { data: all = [] } = useTags();
  return <select aria-label="Filter by tag" className="h-9 rounded-md border bg-background px-2 text-sm" value={value} onChange={(e) => onChange(e.target.value)}><option value="">All tags</option>{all.map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}</select>;
}
export function TagManager() {
  const { data: all = [] } = useTags(); const qc = useQueryClient(); const refresh = () => qc.invalidateQueries({ queryKey: [keys.tags] }); const [name, setName] = useState("");
  return <div className="space-y-2 rounded-lg border bg-card p-5"><h3 className="font-semibold">Tags</h3><div className="flex flex-wrap gap-2">{all.map((t) => <div key={t.id} className="flex items-center gap-1 rounded-md border p-1"><input type="color" aria-label={`Colour for ${t.name}`} value={t.color} onChange={async (e) => { try { await tagsRepo.setColor(t.id, e.target.value); refresh(); } catch (err) { toast.error((err as Error).message); } }} className="h-6 w-6 cursor-pointer border-0 bg-transparent" /><TagChips tags={[t.name]} /><button aria-label="Delete tag" onClick={async () => { try { await tagsRepo.remove(t.id); refresh(); } catch (err) { toast.error((err as Error).message); } }}><X className="h-3 w-3" /></button></div>)}</div><form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; try { await tagsRepo.create(name.trim(), TAG_COLORS[all.length % TAG_COLORS.length]!); setName(""); refresh(); } catch (err) { toast.error((err as Error).message); } }}><input value={name} onChange={(e) => setName(e.target.value)} placeholder="New tag" className="h-9 rounded-md border bg-background px-2 text-sm" /><button className="rounded-md border px-3 text-sm">Add</button></form></div>;
}
