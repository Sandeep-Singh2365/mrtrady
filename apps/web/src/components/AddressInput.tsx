import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { placeDetails, placeSuggest } from "@/lib/places.functions";
import { useInDialog } from "@/lib/inDialog";
import { cn } from "@/lib/utils";

/**
 * Address box with Google address suggestions (Australia/NZ). Works as a normal text box when
 * the Google connection isn't set up. onPick also gives the map position.
 */
export function AddressInput({ value, onChange, onPick, placeholder = "Start typing an address", className, id, ariaLabel = "Address" }: {
  value: string; onChange: (v: string) => void; onPick?: ((p: { address: string; lat: number | null; lng: number | null }) => void) | undefined;
  placeholder?: string; className?: string; id?: string | undefined; ariaLabel?: string;
}) {
  const [items, setItems] = useState<{ id: string; text: string }[]>([]);
  const [open, setOpen] = useState(false);
  const [off, setOff] = useState(false);
  const session = useRef(crypto.randomUUID());
  const seq = useRef(0);
  const typed = useRef(false);
  const inDialog = useInDialog();
  useEffect(() => {
    if (off || !typed.current || value.trim().length < 3) { setItems([]); return; }
    const n = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const r = await placeSuggest({ data: { input: value, session: session.current } });
        if (n !== seq.current) return;
        if (!r.configured) { setOff(true); return; }
        setItems(r.items); setOpen(true);
      } catch { setOff(true); }
    }, 300);
    return () => clearTimeout(t);
  }, [value, off]);
  async function pick(it: { id: string; text: string }) {
    setOpen(false); typed.current = false; onChange(it.text);
    try {
      const d = await placeDetails({ data: { id: it.id, session: session.current } });
      if (d) { onChange(d.address || it.text); onPick?.(d); }
    } catch { /* keep typed text */ }
    session.current = crypto.randomUUID();
  }
  return (
    <div className={cn("relative", className)}>
      <input id={id} aria-label={ariaLabel} autoComplete="street-address" placeholder={placeholder}
        className="block h-11 w-full rounded-md border bg-background px-3 text-base sm:h-10 sm:text-sm"
        value={value} onChange={(e) => { typed.current = true; onChange(e.target.value); }} onFocus={() => items.length && setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
      {open && items.length > 0 && (
        <ul role="listbox" className={cn("mt-1 w-full overflow-auto rounded-md border bg-popover p-1 text-sm text-popover-foreground", inDialog ? "relative max-h-60" : "absolute z-50 max-h-64 shadow-md")}>
          {items.map((it) => (
            <li key={it.id} role="option" aria-selected={false} className="flex cursor-pointer items-center gap-2 rounded px-2 py-2.5 hover:bg-accent" onMouseDown={(e) => { e.preventDefault(); void pick(it); }}>
              <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="truncate">{it.text}</span>
            </li>
          ))}
          <li className="px-2 pt-1 text-right text-[10px] text-muted-foreground">Powered by Google</li>
        </ul>
      )}
    </div>
  );
}
