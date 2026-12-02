import { AddressInput } from "@/components/AddressInput";
import { useInDialog } from "@/lib/inDialog";
import { useEffect, useId, useState } from "react";
import type React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/lib/toast";
import { clientsRepo, type ClientOption } from "@/lib/repos/clients";
import { jobsRepo } from "@/lib/repos/jobs";
import { qk } from "@/lib/queryKeys";

function useDebounced<T>(v: T, ms = 250) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

/** Debounced server-side client search (one page of results). */
export function useClientSearch(term: string, opts: { withPhone?: boolean } = {}) {
  const debounced = useDebounced(term);
  return useQuery({
    queryKey: [...qk.clients.all, "search", debounced, opts.withPhone ?? false],
    queryFn: () => clientsRepo.search(debounced, opts),
    staleTime: 30_000,
  });
}

/** One client with its sites. */
export function useClient(id: string | null | undefined) {
  return useQuery({ queryKey: qk.clients.one(id ?? ""), queryFn: () => clientsRepo.get(id!), enabled: !!id });
}

/** Client names for the rows currently on screen. */
export function useClientNames(ids: (string | null | undefined)[]) {
  const list = [...new Set(ids.filter((x): x is string => !!x))].sort();
  return useQuery({ queryKey: [...qk.clients.all, "names", list], queryFn: () => clientsRepo.names(list), enabled: list.length > 0, staleTime: 60_000 }).data ?? {};
}

type Opt = { id: string; label: string; sub?: string | null };

/** Presentational combobox: the caller supplies the search results and the selected label. */
export function SearchCombo({ selectedLabel, results, searching, onSearch, onPick, placeholder, allowEmpty, emptyLabel = "None", className = "", id, ariaLabel, value, onCreate, createLabel }: {
  onCreate?: ((term: string) => void) | undefined; createLabel?: ((term: string) => string) | undefined;
  selectedLabel: string; results: Opt[]; searching: boolean; onSearch: (t: string) => void; onPick: (id: string) => void;
  placeholder: string; allowEmpty?: boolean | undefined; emptyLabel?: string; className?: string; id?: string | undefined; ariaLabel: string; value: string | null | undefined;
}) {
  const listId = useId();
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const set = (t: string) => { setTerm(t); onSearch(t); setActive(-1); };
  const showCreate = !!(onCreate && term.trim());
  const count = results.length + (showCreate ? 1 : 0);
  const pick = (id: string) => { onPick(id); setOpen(false); setTerm(""); };
  const exact = () => { const t = term.trim().toLowerCase(); return t ? results.find((o) => o.label.trim().toLowerCase() === t) : undefined; };
  function choose(i: number) {
    if (i >= 0 && i < results.length) return pick(results[i]!.id);
    if (showCreate && i === results.length) { onCreate!(term.trim()); setOpen(false); }
  }
  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(count - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Escape") { setOpen(false); }
    else if (e.key === "Enter" && open) {
      e.preventDefault();
      const m = exact();
      if (active >= 0) choose(active);
      else if (m) pick(m.id);
      else if (results.length === 1) pick(results[0]!.id);
      else if (showCreate && !results.length) choose(results.length);
    }
  }
  const optId = (i: number) => `${listId}-o${i}`;
  const inDialog = useInDialog();
  return (
    <div className={`relative ${className}`}>
      <input
        id={id} role="combobox" aria-label={ariaLabel} aria-expanded={open} aria-controls={listId} aria-autocomplete="list" autoComplete="off"
        aria-activedescendant={open && active >= 0 ? optId(active) : undefined}
        className="block h-11 w-full rounded-md border bg-background px-3 text-base text-foreground sm:h-10 sm:text-sm"
        placeholder={placeholder}
        value={open ? term : selectedLabel}
        onFocus={() => { setOpen(true); set(""); }}
        onBlur={() => {
          // Typing a client's exact name counts as choosing it, so "Create" never fails on a typed name.
          const m = exact();
          if (m && m.id !== value) onPick(m.id);
          setTimeout(() => setOpen(false), 150);
        }}
        onChange={(e) => { set(e.target.value); setOpen(true); }}
        onKeyDown={onKey}
      />
      {open && (
        <ul id={listId} role="listbox" className={`${inDialog ? "relative max-h-[45dvh]" : "absolute z-50 max-h-64 shadow-md"} mt-1 w-full overflow-auto rounded-md border bg-popover p-1 text-sm text-popover-foreground`}>
          {allowEmpty && <li role="option" aria-selected={!value} className="cursor-pointer rounded px-2 py-2.5 text-muted-foreground hover:bg-accent" onMouseDown={(e) => { e.preventDefault(); pick(""); }}>{emptyLabel}</li>}
          {results.map((o, i) => (
            <li key={o.id} id={optId(i)} role="option" aria-selected={o.id === value} className={`cursor-pointer rounded px-2 py-2.5 hover:bg-accent ${i === active ? "bg-accent" : ""}`} onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); pick(o.id); }}>
              <div className="truncate">{o.label}</div>
              {o.sub && <div className="truncate text-xs text-muted-foreground">{o.sub}</div>}
            </li>
          ))}
          {!results.length && !showCreate && <li className="px-2 py-2 text-muted-foreground">{searching ? "Searching…" : term.trim() ? "No matches" : "Start typing to search"}</li>}
          {showCreate && (
            <li id={optId(results.length)} role="option" aria-selected={false} className={`cursor-pointer rounded border-t px-2 py-2.5 font-medium text-primary hover:bg-accent ${active === results.length ? "bg-accent" : ""}`} onMouseDown={(e) => { e.preventDefault(); choose(results.length); }}>
              + {createLabel ? createLabel(term.trim()) : `Add "${term.trim()}"`}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

type PickerProps = { value: string | null | undefined; placeholder?: string; allowEmpty?: boolean; emptyLabel?: string; className?: string; id?: string; ariaLabel?: string };

/** Searchable client combobox with inline "+ Add new client" (saves client + site in one step). */
export function ClientPicker({ onChange, withPhone, allowCreate = true, placeholder = "Search clients…", ariaLabel = "Client", emptyLabel = "No client", ...p }: PickerProps & { onChange: (id: string, client: ClientOption | null) => void; withPhone?: boolean; allowCreate?: boolean }) {
  const [term, setTerm] = useState("");
  const [draft, setDraft] = useState<{ name: string; phone: string; address: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();
  const { data: selected } = useClient(p.value);
  const { data = [], isFetching } = useClientSearch(term, withPhone ? { withPhone } : {});
  async function saveDraft() {
    if (!draft) return;
    setSaving(true);
    try {
      const c = await clientsRepo.quickCreate(draft);
      qc.invalidateQueries({ queryKey: qk.clients.all });
      toast.success(`Client "${c.name}" added`);
      setDraft(null);
      onChange(c.id, c);
    } catch (e) { toast.error(e); } finally { setSaving(false); }
  }
  return (
    <div className={p.className ?? ""}>
      <SearchCombo {...p} className="" placeholder={placeholder} ariaLabel={ariaLabel} emptyLabel={emptyLabel} selectedLabel={selected?.name ?? ""} searching={isFetching} onSearch={setTerm}
        results={data.map((c) => ({ id: c.id, label: c.name, sub: c.phone ?? c.email }))}
        onPick={(id) => onChange(id, data.find((c) => c.id === id) ?? null)}
        onCreate={allowCreate ? (t) => setDraft({ name: t, phone: "", address: "" }) : undefined}
        createLabel={(t) => `Add "${t}" as new client`} />
      {draft && (
        <div className="mt-2 space-y-2 rounded-md border bg-muted/40 p-2" role="group" aria-label="New client">
          <input aria-label="Client name" className="block h-10 w-full rounded-md border bg-background px-2 text-sm" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <input aria-label="Mobile" type="tel" inputMode="tel" placeholder="Mobile" className="block h-10 w-full rounded-md border bg-background px-2 text-sm" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
          <AddressInput ariaLabel="Site address" placeholder="Site address" value={draft.address} onChange={(v) => setDraft((d) => (d ? { ...d, address: v } : d))} />
          <div className="flex gap-2">
            <button type="button" disabled={saving} onClick={saveDraft} className="h-9 flex-1 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50">{saving ? "Saving…" : "Save client"}</button>
            <button type="button" onClick={() => setDraft(null)} className="h-9 rounded-md border px-3 text-sm">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Searchable job combobox (by title or job number). */
export function JobPicker({ onChange, placeholder = "Search jobs…", ariaLabel = "Job", emptyLabel = "No job", ...p }: PickerProps & { onChange: (id: string) => void }) {
  const [term, setTerm] = useState("");
  const debounced = useDebounced(term);
  const { data: selected } = useQuery({ queryKey: [...qk.jobs.one(p.value ?? ""), "option"], queryFn: () => jobsRepo.option(p.value!), enabled: !!p.value });
  const { data = [], isFetching } = useQuery({ queryKey: [...qk.jobs.all, "search", debounced], queryFn: () => jobsRepo.search(debounced), staleTime: 30_000 });
  return (
    <SearchCombo {...p} allowEmpty={p.allowEmpty ?? true} placeholder={placeholder} ariaLabel={ariaLabel} emptyLabel={emptyLabel} selectedLabel={selected ? `#${selected.job_no} ${selected.title}` : ""} searching={isFetching} onSearch={setTerm}
      results={data.map((j) => ({ id: j.id, label: `#${j.job_no} ${j.title}` }))} onPick={onChange} />
  );
}
