import { useState } from "react";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { Banknote, CreditCard, Landmark, ReceiptText, Trash2 } from "lucide-react";
import { paymentsRepo } from "@/lib/repos/payments";
import { invoiceBalance } from "@mrtrady/domain/accounting";
import { money, type Line } from "@mrtrady/domain/money";
import { workflows } from "@/lib/repos/workflows";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const PAY_METHODS = [
  { key: "card", label: "Card", icon: CreditCard },
  { key: "cash", label: "Cash", icon: Banknote },
  { key: "bank", label: "Bank transfer", icon: Landmark },
  { key: "cheque", label: "Cheque", icon: ReceiptText },
] as const;

type Pay = { id: string; amount: number; method: string; paid_at: string; reference: string | null };
type Credit = { id: string; amount: number; reason: string | null; issued_at: string };

export function InvoicePayments({ invoice, onChange }: {
  invoice: { id: string; status: string; tax_rate: number; discount?: number; invoice_lines: Line[]; payments: Pay[]; credit_notes: Credit[] };
  onChange: () => void;
  onPaidInFull?: () => Promise<void>;
}) {
  const bal = invoiceBalance(invoice.invoice_lines, invoice.tax_rate, invoice.payments, invoice.credit_notes, invoice.discount ?? 0);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("bank");
  const [ref, setRef] = useState("");
  const [credit, setCredit] = useState("");
  const [reason, setReason] = useState("");

  // The database marks the invoice (and job) paid or reopens it after every payment/credit change.
  async function afterChange(_extra: number) { onChange(); }

  return (
    <div className="no-print mx-auto max-w-4xl px-4 sm:px-6">
      <div className="space-y-3 rounded-lg border bg-card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-semibold">Payments</h3>
          <div className="flex flex-wrap items-center gap-2 text-sm"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${bal.balance <= 0 ? "bg-success/15 text-success" : bal.paid > 0 ? "bg-warning/20 text-foreground" : "bg-destructive/10 text-destructive"}`}>{bal.balance <= 0 ? "Paid" : bal.paid > 0 ? "Part paid" : "Unpaid"}</span> Total {money(bal.total)} · Paid {money(bal.paid)}{bal.credited ? ` · Credited ${money(bal.credited)}` : ""} · <b className={bal.balance > 0 ? "text-destructive" : "text-success"}>Balance {money(bal.balance)}</b></div>
        </div>
        <ul className="space-y-1 text-sm">
          {invoice.payments.map((p) => <li key={p.id} className="flex justify-between"><span>{format(new Date(p.paid_at), "d MMM yyyy")} · {p.method}{p.reference ? ` · ${p.reference}` : ""}</span><span className="flex items-center gap-2">{money(p.amount)}<button aria-label="Remove payment" onClick={async () => { try { await paymentsRepo.removePayment(p.id); onChange(); } catch (e) { toast.error((e as Error).message); } }}><Trash2 className="h-3.5 w-3.5" /></button></span></li>)}
          {invoice.credit_notes.map((c) => <li key={c.id} className="flex justify-between text-muted-foreground"><span>Credit note {format(new Date(c.issued_at), "d MMM yyyy")}{c.reason ? ` · ${c.reason}` : ""}</span><span className="flex items-center gap-2">−{money(c.amount)}<button aria-label="Remove credit" onClick={async () => { try { await paymentsRepo.removeCredit(c.id); onChange(); } catch (e) { toast.error((e as Error).message); } }}><Trash2 className="h-3.5 w-3.5" /></button></span></li>)}
        </ul>
        {bal.balance > 0 && invoice.status !== "void" && (
          <div className="grid gap-3 md:grid-cols-2">
            <form className="space-y-3 md:col-span-2" aria-label="Take payment" onSubmit={async (e) => {
              e.preventDefault(); const a = Number(amount || bal.balance); if (a <= 0) return;
              if (a > bal.balance + 0.005) { toast.error(`That's more than the ${money(bal.balance)} owing`); return; }
              try {
                const r = await workflows.recordPayment(invoice.id, a, method, ref);
                setAmount(""); setRef(""); toast.success(r.status === "paid" ? "Payment recorded — invoice paid in full" : `Part payment recorded — ${money(bal.balance - a)} still owing`);
                onChange();
              } catch (err) { toast.error((err as Error).message); }
            }}>
              <h4 className="text-sm font-semibold">Take payment</h4>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Payment method">
                {PAY_METHODS.map((m) => (
                  <button key={m.key} type="button" role="radio" aria-checked={method === m.key} onClick={() => setMethod(m.key)}
                    className={`flex h-14 flex-col items-center justify-center rounded-lg border text-sm font-medium ${method === m.key ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/30" : "bg-background hover:bg-accent"}`}>
                    <m.icon className="h-5 w-5" />{m.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input aria-label="Amount" type="number" inputMode="decimal" step="0.01" placeholder={bal.balance.toFixed(2)} className="h-11 w-36 text-base" value={amount} onChange={(e) => setAmount(e.target.value)} />
                <Button type="button" size="sm" variant={amount === "" ? "secondary" : "outline"} onClick={() => setAmount("")}>Full {money(bal.balance)}</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setAmount((Math.round(bal.balance * 50) / 100).toFixed(2))}>Half</Button>
                <Input aria-label="Reference" placeholder={method === "cash" ? "Note (optional)" : "Reference / receipt no."} className="h-11 min-w-0 flex-1" value={ref} onChange={(e) => setRef(e.target.value)} />
              </div>
              <Button type="submit" size="lg" className="h-12 w-full text-base">Record {money(Number(amount || bal.balance))} {PAY_METHODS.find((m) => m.key === method)?.label.toLowerCase()} payment</Button>
            </form>
            <form className="flex flex-wrap gap-2 md:col-span-2" onSubmit={async (e) => {
              e.preventDefault(); const a = Number(credit); if (a <= 0) return;
              try { await paymentsRepo.addCredit(invoice.id, a, reason); setCredit(""); setReason(""); await afterChange(0 + a); } catch (err) { toast.error((err as Error).message); }
            }}>
              <Input type="number" step="0.01" placeholder="Credit amount" className="w-32" value={credit} onChange={(e) => setCredit(e.target.value)} />
              <Input placeholder="Reason" className="w-32" value={reason} onChange={(e) => setReason(e.target.value)} />
              <Button type="submit" variant="outline">Issue credit</Button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
