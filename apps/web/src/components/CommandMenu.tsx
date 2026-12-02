import { useNavigate } from "@/compat/router";
import { useEffect, useState } from "react";
import { Moon, Sun, Command as CmdIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { fieldPlusRepo, type SearchHit } from "@/lib/repos/fieldPlus";
import { keys } from "@/lib/queryKeys";

const KIND_LABEL: Record<SearchHit["kind"], string> = { client: "Client", site: "Address", job: "Job", quote: "Quote", invoice: "Invoice" };
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

export type NavItem = { to: string; label: string };

/** Ctrl/Cmd+K quick jump to any page. */
export function CommandMenu({ items }: { items: readonly NavItem[] }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  const go = (to: string) => { setOpen(false); navigate({ to }); };
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const { data: hits = [], isFetching } = useQuery({ queryKey: [keys.globalSearch, debounced], queryFn: () => fieldPlusRepo.globalSearch(debounced), enabled: open && debounced.length >= 1, staleTime: 15_000 });
  function openHit(h: SearchHit) {
    setOpen(false);
    if (h.kind === "client" || h.kind === "site") navigate({ to: "/clients/$id", params: { id: h.id } });
    else if (h.kind === "job") navigate({ to: "/jobs/$id", params: { id: h.id } });
    else if (h.kind === "quote") navigate({ to: "/quotes/$id", params: { id: h.id } });
    else navigate({ to: "/invoices/$id", params: { id: h.id } });
  }
  return (
    <>
      <button onClick={() => setOpen(true)} className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs text-muted-foreground hover:bg-muted" aria-label="Search everything">
        <CmdIcon className="h-3 w-3" />K
      </button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Search clients, job #, address, invoice… or go to a page" value={q} onValueChange={setQ} />
        <CommandList>
          <CommandEmpty>{isFetching ? "Searching…" : "Nothing found."}</CommandEmpty>
          {hits.length > 0 && (
            <CommandGroup heading="Records">
              {hits.map((h) => (
                <CommandItem key={`${h.kind}-${h.id}-${h.label}`} value={`${h.kind} ${h.label} ${h.sub ?? ""} ${q}`} onSelect={() => openHit(h)}>
                  <span className="mr-2 rounded bg-muted px-1.5 text-[10px] uppercase text-muted-foreground">{KIND_LABEL[h.kind]}</span>
                  <span className="truncate">{h.label}</span>
                  {h.sub && <span className="ml-auto truncate pl-2 text-xs text-muted-foreground">{h.sub}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          <CommandGroup heading="Pages">
            {items.map((i) => <CommandItem key={i.to} onSelect={() => go(i.to)}>{i.label}</CommandItem>)}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => { setDark(document.documentElement.classList.contains("dark")); }, []);
  function toggle() {
    const d = !dark;
    setDark(d);
    document.documentElement.classList.toggle("dark", d);
    localStorage.setItem("mt_theme", d ? "dark" : "light");
  }
  return (
    <button onClick={toggle} className="rounded-md p-2 hover:bg-muted" aria-label={dark ? "Light mode" : "Dark mode"}>
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

/** Apply the saved theme once on load. */
export function useSavedTheme() {
  useEffect(() => { if (localStorage.getItem("mt_theme") === "dark") document.documentElement.classList.add("dark"); }, []);
}
