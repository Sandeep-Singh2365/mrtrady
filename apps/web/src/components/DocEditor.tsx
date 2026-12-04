import { useEffect, useState } from "react";
import { documentStrategy, type DocumentType } from "@/lib/documents";
import { discountFrom, money, type DiscountMode } from "@mrtrady/domain/money";
import { DiscountInput } from "@/components/PricingTotals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/lib/toast";
import type { DocumentLine } from "@/lib/repos/workflows";
import { useQuery } from "@tanstack/react-query";
import { itemsRepo, type PriceItem } from "@/lib/repos/items";
import { useDraft } from "@/lib/useDraft";
import { keys } from "@/lib/queryKeys";
import { lineAmounts, paymentSlip, taxIdLabel, type DocBusiness, type PaymentSlip } from "@/lib/docLayout";

/** Line description that doubles as a price-book search (fills price, cost and item). */
function LineDescription({ value, disabled, label, onText, onItem }: { value: string; disabled: boolean; label: string; onText: (v: string) => void; onItem: (i: PriceItem) => void }) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  useEffect(() => { const t = setTimeout(() => setTerm(value), 250); return () => clearTimeout(t); }, [value]);
  const { data = [] } = useQuery({ queryKey: [keys.items, "price-search", term], queryFn: () => itemsRepo.search(term), enabled: open && !disabled, staleTime: 60_000 });
  return <div className="relative">
    <Input aria-label={label} value={value} disabled={disabled} autoComplete="off" onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onChange={(e) => { onText(e.target.value); setOpen(true); }} />
    {open && !disabled && data.length > 0 && <ul role="listbox" aria-label="Price book" className="no-print absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border bg-popover p-1 text-sm text-popover-foreground shadow-md">
      {data.map((it) => <li key={it.id} role="option" aria-selected={false} className="flex cursor-pointer justify-between gap-2 rounded px-2 py-2 hover:bg-accent" onMouseDown={(e) => { e.preventDefault(); onItem(it); setOpen(false); }}>
        <span className="truncate">{it.name}</span><span className="shrink-0 text-muted-foreground">{money(it.unit_price)}</span>
      </li>)}
    </ul>}
  </div>;
}

export type DocLine = DocumentLine & { id?: string; sort?: number; unit_price: number; optional?: boolean; selected?: boolean };

export type DocParty = { name: string; contact_name?: string | null; phone?: string | null; email?: string | null; billing_address?: string | null; address?: string | null };

type Props = {
  kind: DocumentType; number: string; client?: DocParty | null;
  issueDate: string; dueLabel?: string; dueDate?: string | null; validUntil?: string | null;
  taxRate: number; notes?: string | null; lines: DocLine[];
  editable?: boolean; onSaveLines?: (lines: DocLine[]) => Promise<void>;
  divisionId?: string | null; divisions?: { id: string; name: string }[]; onDivision?: (id: string | null) => void;
  discount?: number | undefined; onDiscount?: ((value: number) => void) | undefined;
  /** Letterhead (business settings merged with division branding). */
  business?: DocBusiness | undefined;
  site?: { name?: string | null; address?: string | null } | undefined;
  job?: { number: string; title: string; description?: string | null } | undefined;
  docNo?: number | string; reference?: string | null; paid?: number; cardLink?: string | null;
};

function Letterhead({ b }: { b?: DocBusiness | undefined }) {
  if (!b) return <div className="h-16" />;
  const contact = [b.phone, b.email, b.website].filter(Boolean).join("  ·  ");
  return <div className="flex min-w-0 items-start gap-3">
    {b.logo_url && <img src={b.logo_url} alt={`${b.name} logo`} className="h-16 w-16 shrink-0 rounded object-contain" />}
    <div className="min-w-0 text-sm leading-snug">
      <p className="font-display text-xl font-bold text-foreground">{b.name}</p>
      {b.legal_name && b.legal_name !== b.name && <p className="text-muted-foreground">{b.legal_name}</p>}
      {b.abn && <p className="font-medium">{taxIdLabel(b.country)} {b.abn}{b.gst_registered !== false ? " · GST registered" : ""}</p>}
      {b.address && <p className="whitespace-pre-line text-muted-foreground">{b.address}</p>}
      {contact && <p className="break-words text-muted-foreground">{contact}</p>}
    </div>
  </div>;
}

function Party({ title, lines }: { title: string; lines: (string | null | undefined)[] }) {
  const shown = lines.filter((l): l is string => !!l && l.trim() !== "");
  return <div className="avoid-break min-w-0 rounded-md border p-3 text-sm">
    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
    {shown.length ? shown.map((l, i) => <p key={i} className={i === 0 ? "font-semibold" : "whitespace-pre-line text-muted-foreground"}>{l}</p>) : <p className="text-muted-foreground">—</p>}
  </div>;
}

function Slip({ slip, balance }: { slip: PaymentSlip; balance: number }) {
  return <section aria-label="How to pay" className="avoid-break mt-8 border-t-2 border-dashed pt-4 text-sm">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-base font-bold">How to pay</h3><p className="text-muted-foreground">✂ Remittance advice</p></div>
    <div className="mt-3 grid gap-4 sm:grid-cols-3 print:grid-cols-3">
      {slip.bank.length > 0 && <div><p className="font-semibold">Bank transfer (EFT)</p>{slip.bank.map((r) => <p key={r.label}><span className="text-muted-foreground">{r.label}:</span> {r.value}</p>)}</div>}
      {(slip.payid || slip.bpay) && <div>
        {slip.payid && <><p className="font-semibold">PayID</p><p>{slip.payid}</p></>}
        {slip.bpay && <div className="mt-2 inline-block rounded border px-2 py-1"><p className="font-semibold">BPAY®</p><p><span className="text-muted-foreground">Biller code:</span> {slip.bpay.biller}</p><p><span className="text-muted-foreground">Ref:</span> {slip.bpay.crn}</p></div>}
      </div>}
      {slip.other && <div className="whitespace-pre-line"><p className="font-semibold">Payment details</p>{slip.other}</div>}
      <div className="rounded-md bg-muted p-3 print:bg-transparent print:border">
        <p><span className="text-muted-foreground">Reference:</span> <b>{slip.reference}</b></p>
        <p className="text-lg"><span className="text-sm text-muted-foreground">Amount due:</span> <b>{money(balance)}</b></p>
        {slip.cardLink && <p className="mt-1 break-all"><span className="text-muted-foreground">Pay by card:</span> <a className="text-primary underline" href={slip.cardLink}>{slip.cardLink.replace(/^https?:\/\//, "")}</a></p>}
      </div>
    </div>
    {slip.terms && <p className="mt-3 text-muted-foreground">{slip.terms}</p>}
  </section>;
}

export function DocEditor(p: Props) {
  const [draft, setDraft] = useState<DocLine[]>(p.lines);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [disc, setDisc] = useState<{ mode: DiscountMode; value: number }>({ mode: "amount", value: Number(p.discount ?? 0) });
  // Unsaved line edits are kept as a draft (per user + business) if the user goes back or opens something else.
  const kept = useDraft<DocLine[] | null>(`doc-lines:${p.kind}:${p.number}`, null, { label: `${p.kind === "quote" ? "Quote" : p.kind === "invoice" ? "Invoice" : "Document"} ${p.number} — unsaved lines` });
  useEffect(() => { if (kept.restored && kept.value) { setDraft(kept.value); setDirty(true); } else { setDraft(p.lines); setDirty(false); } }, [p.lines, kept.restored]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (lines: DocLine[]) => { setDraft(lines); setDirty(true); if (p.editable) kept.setValue(lines); };
  const discardDraft = () => { kept.clear(); setDraft(p.lines); setDirty(false); };
  const strategy = documentStrategy(p.kind);
  const totals = strategy.totals(draft, p.taxRate, p.discount ?? 0);
  const paid = Number(p.paid ?? 0);
  const balance = Math.max(0, Math.round((totals.total - paid) * 100) / 100);
  const b = p.business;
  const slip = strategy.showPaymentSlip && b ? paymentSlip(b, { number: p.number, docNo: p.docNo ?? p.number, amount: balance, dueDate: p.dueDate ?? null, cardLink: p.cardLink ?? null }) : null;
  const gstLabel = "GST";
  async function save() {
    if (!p.onSaveLines) return;
    setSaving(true);
    try { await p.onSaveLines(draft); setDirty(false); kept.clear(); toast.success("All document lines saved"); }
    catch (e) { toast.error((e as Error).message); }
    finally { setSaving(false); }
  }
  const cols = "md:grid-cols-[minmax(0,1fr)_72px_104px_80px_100px_32px] print:grid-cols-[minmax(0,1fr)_60px_90px_70px_90px]";
  return <article className="print-doc mx-auto mt-6 max-w-4xl rounded-lg border border-t-4 bg-card p-4 text-card-foreground shadow-sm sm:p-8" style={b?.brand_color ? { borderTopColor: b.brand_color } : undefined}>
    <header className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-start sm:justify-between print:flex-row">
      <Letterhead b={b} />
      <div className="shrink-0 text-sm sm:text-right print:text-right">
        <h2 className="text-2xl font-bold uppercase tracking-wide" style={b?.brand_color ? { color: b.brand_color } : undefined}>{strategy.title}</h2>
        <p className="text-lg font-semibold">{p.number}</p>
        <dl className="mt-1 grid grid-cols-[auto_auto] justify-start gap-x-3 sm:justify-end print:justify-end">
          <dt className="text-muted-foreground">Issued</dt><dd className="font-medium">{p.issueDate}</dd>
          {p.dueDate && <><dt className="text-muted-foreground">{p.dueLabel ?? "Due"}</dt><dd className="font-medium">{p.dueDate}</dd></>}
          {p.validUntil && <><dt className="text-muted-foreground">Valid until</dt><dd className="font-medium">{p.validUntil}</dd></>}
          {p.job && <><dt className="text-muted-foreground">Job</dt><dd className="font-medium">{p.job.number}</dd></>}
          {p.reference && <><dt className="text-muted-foreground">Your ref</dt><dd className="font-medium">{p.reference}</dd></>}
        </dl>
        {p.divisions && <select aria-label="Division" className="no-print mt-2 h-9 rounded border bg-background px-2" value={p.divisionId ?? ""} onChange={(e) => p.onDivision?.(e.target.value || null)}><option value="">Main business brand</option>{p.divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}
      </div>
    </header>
    <div className="grid gap-3 py-4 sm:grid-cols-2 print:grid-cols-2">
      <Party title="Bill to" lines={[p.client?.name, p.client?.contact_name ? `Attn: ${p.client.contact_name}` : null, p.client?.billing_address ?? p.client?.address, p.client?.phone, p.client?.email]} />
      <Party title="Job site" lines={[p.site?.name, p.site?.address ?? (p.site ? null : p.client?.billing_address ?? p.client?.address)]} />
    </div>
    {p.job && <div className="avoid-break mb-4 text-sm"><p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{p.kind === "quote" ? "Scope of work" : "Work completed"}</p><p className="font-medium">{p.job.title}</p>{p.job.description && <p className="whitespace-pre-line text-muted-foreground">{p.job.description}</p>}</div>}
    <div className="space-y-0">
      <div className={`hidden gap-2 border-b-2 pb-1 text-xs font-semibold uppercase text-muted-foreground md:grid print:grid ${cols}`}><span>Description</span><span className="text-right">Qty</span><span className="text-right">Unit price</span><span className="text-right">{gstLabel}</span><span className="text-right">Amount</span><span className="print:hidden" /></div>
      {draft.map((l, i) => { const a = lineAmounts(l.qty, l.unit_price, p.taxRate); return <div key={l.id ?? `draft-${i}`} className={`avoid-break grid grid-cols-[1fr_72px_96px] items-center gap-2 border-b py-2 ${cols}`}>
        <div className="col-span-3 md:col-span-1 print:col-span-1">
          {p.editable ? <LineDescription label={`Line ${i + 1} description`} value={l.description} disabled={false} onText={(v) => change(draft.map((x, j) => j === i ? { ...x, description: v } : x))} onItem={(it) => change(draft.map((x, j) => j === i ? { ...x, description: it.description ? `${it.name} — ${it.description}` : it.name, unit_price: Number(it.unit_price), unit_cost: Number(it.cost_price), item_id: it.id } : x))} />
            : <p className="whitespace-pre-line text-sm">{l.description}</p>}
          {p.editable && <p className="hidden whitespace-pre-line text-sm print:block">{l.description}</p>}
        </div>
        {p.editable ? <>
          <Input aria-label={`Line ${i + 1} quantity`} className="text-right print:hidden" type="number" min="0" step="0.01" inputMode="decimal" value={l.qty} onChange={(e) => change(draft.map((x, j) => j === i ? { ...x, qty: +e.target.value } : x))} />
          <Input aria-label={`Line ${i + 1} unit price`} className="text-right print:hidden" type="number" min="0" step="0.01" inputMode="decimal" value={l.unit_price} onChange={(e) => change(draft.map((x, j) => j === i ? { ...x, unit_price: +e.target.value } : x))} />
          <span className="hidden text-right text-sm print:block">{l.qty}</span><span className="hidden text-right text-sm print:block">{money(l.unit_price)}</span>
        </> : <><span className="text-right text-sm">{l.qty}</span><span className="text-right text-sm">{money(l.unit_price)}</span></>}
        <span className="hidden text-right text-sm text-muted-foreground md:block print:block">{money(a.gst)}</span>
        <span className="text-right text-sm font-medium max-md:col-span-3 print:col-span-1">{money(a.ex)}</span>
        {p.editable ? <button aria-label={`Remove line ${i + 1}`} className="no-print h-9 text-right text-lg text-destructive max-md:col-span-3" onClick={() => change(draft.filter((_, j) => j !== i))}>×</button> : <span className="hidden md:block print:hidden" />}
      </div>; })}
      {!draft.length && <p className="py-6 text-center print:hidden text-sm text-muted-foreground">No lines yet{p.editable ? " — tap “Add line” and start typing to pick from your price list." : "."}</p>}
    </div>
    {p.editable && dirty && kept.restored && <div className="no-print mt-3 flex items-center gap-2 rounded-md border border-primary/40 bg-primary/5 px-3 py-2 text-sm">Unsaved lines restored from your last visit.<button type="button" className="ml-auto font-medium text-primary underline" onClick={discardDraft}>Discard</button></div>}
    {p.editable && <div className="no-print mt-3 flex flex-wrap gap-2"><Button variant="outline" onClick={() => change([...draft, { description: "", qty: 1, unit_price: 0 }])}>+ Add line</Button><Button onClick={save} disabled={!dirty || saving || draft.some((l) => !l.description.trim() || l.qty < 0 || l.unit_price < 0)}>{saving ? "Saving…" : dirty ? "Save all lines" : "Lines saved"}</Button></div>}
    <div className="avoid-break ml-auto mt-5 max-w-xs space-y-1 text-sm">
      <div className="flex justify-between"><span>Subtotal (ex GST)</span><span>{money(totals.subtotal)}</span></div>
      {p.onDiscount ? <label className="no-print flex items-center justify-between gap-2">Discount<DiscountInput compact mode={disc.mode} value={disc.mode === "amount" ? (p.discount ?? 0) : disc.value} onChange={(mode, value) => { setDisc({ mode, value }); p.onDiscount?.(discountFrom(totals.subtotal, mode, value)); }} /></label> : null}
      {totals.discount > 0 && <div className={`justify-between ${p.onDiscount ? "hidden print:flex" : "flex"}`}><span>Discount</span><span>−{money(totals.discount)}</span></div>}
      <div className="flex justify-between"><span>{gstLabel} ({p.taxRate}%)</span><span>{money(totals.tax)}</span></div>
      <div className="flex justify-between border-t pt-2 text-lg font-bold"><span>Total{p.taxRate > 0 ? " (inc GST)" : ""}</span><span>{money(totals.total)}</span></div>
      {p.kind === "invoice" && paid > 0 && <><div className="flex justify-between"><span>Paid</span><span>−{money(paid)}</span></div><div className="flex justify-between border-t pt-1 text-base font-bold"><span>Balance due</span><span>{money(balance)}</span></div></>}
    </div>
    {p.notes && <div className="avoid-break mt-6 whitespace-pre-wrap border-t pt-4 text-sm">{p.notes}</div>}
    {b?.terms && <div className="avoid-break mt-4 whitespace-pre-wrap text-xs text-muted-foreground"><b>Terms: </b>{b.terms}</div>}
    {slip && <Slip slip={slip} balance={balance} />}
    <footer className="mt-8 flex flex-wrap justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
      <span>{b?.doc_footer ?? "Thank you for your business"}</span><span>Created with Mr Trady</span>
    </footer>
    <div className="no-print mt-6"><Button variant="outline" onClick={() => window.print()}>Print / save PDF</Button></div>
  </article>;
}
