import { money, type DiscountMode } from "@mrtrady/domain/money";
import { Input } from "@/components/ui/input";

/** $ / % switch + value input, shared by New Job, the job card and documents. */
export function DiscountInput({ mode, value, onChange, compact }: { mode: DiscountMode; value: number | string; onChange: (mode: DiscountMode, value: number) => void; compact?: boolean }) {
  return (
    <div className="flex items-center gap-1">
      <div role="group" aria-label="Discount type" className="inline-flex shrink-0 overflow-hidden rounded-md border">
        {(["amount", "percent"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => onChange(m, Number(value || 0))} className={`min-h-8 px-2.5 text-xs font-semibold ${mode === m ? "bg-primary text-primary-foreground" : "bg-background"}`}>{m === "amount" ? "$" : "%"}</button>
        ))}
      </div>
      <Input aria-label="Discount" type="number" min="0" max={mode === "percent" ? 100 : undefined} step="0.01" className={`${compact ? "h-8 w-20" : "w-24"} text-right`} value={value} onChange={(e) => onChange(mode, Number(e.target.value))} />
    </div>
  );
}

export function TotalsRows({ s, taxLabel = "GST" }: { s: { subtotal: number; discount: number; tax: number; total: number; deposit?: number; balance?: number }; taxLabel?: string }) {
  const row = (l: string, v: string, strong?: boolean) => <div className={`flex justify-between ${strong ? "text-base font-semibold" : ""}`}><span>{l}</span><span>{v}</span></div>;
  return (
    <div className="space-y-1 text-sm">
      {row("Subtotal", money(s.subtotal))}
      {s.discount > 0 && row("Discount", `−${money(s.discount)}`)}
      {row(taxLabel, money(s.tax))}
      {row("Total (inc GST)", money(s.total), true)}
      {!!s.deposit && row("Deposit / prepaid", `−${money(s.deposit)}`)}
      {s.balance !== undefined && !!s.deposit && row("Balance due", money(s.balance), true)}
    </div>
  );
}
