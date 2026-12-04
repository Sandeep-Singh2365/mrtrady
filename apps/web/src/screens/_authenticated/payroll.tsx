import { backOfficeRepo } from "@/lib/repos/backOffice";
import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { endOfWeek, format, startOfWeek, subWeeks } from "date-fns";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { Card, Table } from "@/components/Kit";
import { downloadCsv, timesheetHours } from "@mrtrady/domain/accounting";
import { unwrap } from "@/lib/data";
import { money } from "@mrtrady/domain/money";
import { abaFile, awardPay, type AbaPayee } from "@/lib/phase5";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/payroll")({
  head: () => ({ meta: [{ title: "Payroll & bank payments — Mr Trady" }] }),
  component: Payroll,
});

type Bank = { bank: string; userName: string; userId: string; fromBsb: string; fromAccount: string; fromName: string };
const BANK_KEY = "mrtrady-aba";

function Payroll() {
  const qc = useQueryClient();
  const [weeksAgo, setWeeksAgo] = useState(1);
  const [bank, setBank] = useState<Bank>({ bank: "CBA", userName: "", userId: "000000", fromBsb: "", fromAccount: "", fromName: "" });
  useEffect(() => { const s = localStorage.getItem(BANK_KEY); if (s) setBank(JSON.parse(s)); }, []);
  const from = startOfWeek(subWeeks(new Date(), weeksAgo), { weekStartsOn: 1 }), to = endOfWeek(from, { weekStartsOn: 1 });
  const { data } = useQuery({ queryKey: [keys.payroll, from.toISOString()], queryFn: async () => {
    const [p, t, b] = await backOfficeRepo.payrollWeek(from, to);
    return { staff: unwrap(p), ts: unwrap(t), bills: unwrap(b) };
  } });
  if (!data) return null;

  const rows = data.staff.map((s) => {
    const mine = data.ts.filter((t) => t.user_id === s.id);
    const work = mine.filter((t) => t.kind !== "travel"), travel = mine.filter((t) => t.kind === "travel");
    const res = work.map((t) => awardPay({ start: new Date(t.clock_in), hours: timesheetHours(t) }, { baseRate: Number(s.hourly_rate), apprentice: s.apprentice }));
    const travelH = travel.reduce((x, t) => x + timesheetHours(t), 0);
    const sum = (k: "ordinary" | "ot15" | "ot2" | "gross") => res.reduce((x, r) => x + r[k], 0);
    const gross = Math.round((sum("gross") + travelH * Number(s.hourly_rate)) * 100) / 100;
    return { s, ordinary: sum("ordinary"), ot15: sum("ot15"), ot2: sum("ot2"), travelH, gross };
  });

  function saveBank(b: Bank) { setBank(b); localStorage.setItem(BANK_KEY, JSON.stringify(b)); }
  function exportAba(name: string, payees: AbaPayee[]) {
    const ok = payees.filter((p) => p.bsb && p.account && p.amount > 0);
    if (!bank.fromBsb || !bank.fromAccount) { toast.error("Enter your business bank details first"); return; }
    if (!ok.length) { toast.error("No payees with bank details"); return; }
    const blob = new Blob([abaFile({ ...bank, description: name.slice(0, 12), date: new Date(), payees: ok })], { type: "text/plain" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${name}-${format(new Date(), "yyyy-MM-dd")}.aba`; a.click();
    toast.success(`${ok.length} payment(s) in file${ok.length < payees.length ? ` — ${payees.length - ok.length} skipped (no bank details)` : ""}`);
  }

  return (
    <>
      <PageHeader title="Payroll & bank payments" subtitle="Award pay rates from timesheets, and ABA files to upload to your bank (CBA, NAB, ANZ, Westpac and others)." />
      <div className="space-y-6 p-6">
        <Card title="Your business bank account (for ABA files)">
          <div className="grid gap-2 md:grid-cols-6">
            {(["bank", "userName", "userId", "fromBsb", "fromAccount", "fromName"] as const).map((k) => (
              <label key={k} className="text-xs text-muted-foreground">{{ bank: "Bank code (CBA/NAB/ANZ/WBC)", userName: "Account holder name", userId: "APCA user ID", fromBsb: "BSB", fromAccount: "Account no.", fromName: "Remitter name" }[k]}
                <Input value={bank[k]} onChange={(e) => saveBank({ ...bank, [k]: e.target.value })} /></label>
            ))}
          </div>
        </Card>

        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setWeeksAgo(weeksAgo + 1)}>← Earlier</Button>
          <span className="text-sm font-medium">Week {format(from, "d MMM")} – {format(to, "d MMM yyyy")}</span>
          <Button variant="outline" disabled={weeksAgo === 0} onClick={() => setWeeksAgo(weeksAgo - 1)}>Later →</Button>
        </div>
        <Table head={["Staff", "Rate", "Ordinary h", "1.5x h", "2x h", "Travel h", "Gross pay"]} rows={rows.map((r) => [
          r.s.full_name + (r.s.apprentice ? " (apprentice)" : ""),
          <Input key="r" type="number" className="w-24" defaultValue={r.s.hourly_rate} onBlur={async (e) => { await backOfficeRepo.setHourlyRate(r.s.id, Number(e.target.value)); qc.invalidateQueries({ queryKey: [keys.payroll] }); }} />,
          r.ordinary.toFixed(2), r.ot15.toFixed(2), r.ot2.toFixed(2), r.travelH.toFixed(2), money(r.gross)])} />
        <p className="text-xs text-muted-foreground">Rules: weekdays first 7.6h ordinary, next 2h time-and-a-half, then double; Saturday first 2h time-and-a-half then double; Sunday double; shifts starting after 6pm get 15% night loading; apprentices paid 60% of the rate. Check against your award.</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => downloadCsv("payroll", rows.map((r) => ({ staff: r.s.full_name, ordinary: r.ordinary, ot15: r.ot15, ot2: r.ot2, travel: r.travelH, gross: r.gross })))}>Payroll CSV</Button>
          <Button onClick={() => exportAba("Wages", rows.map((r) => ({ bsb: r.s.bsb ?? "", account: r.s.account_no ?? "", name: r.s.full_name, amount: r.gross, reference: "Wages" })))}>Wages ABA file</Button>
        </div>

        <h3 className="font-semibold">Unpaid supplier bills</h3>
        <Table head={["Supplier", "Bill", "Amount", "BSB", "Account"]} rows={data.bills.map((b) => [b.suppliers?.name ?? "—", b.bill_no ?? "", money(Number(b.amount) + Number(b.tax)),
          <Input key="b" className="w-24" defaultValue={b.suppliers?.bsb ?? ""} onBlur={async (e) => { if (b.supplier_id) await backOfficeRepo.updateSupplier(b.supplier_id, { bsb: e.target.value }); }} />,
          <Input key="a" className="w-32" defaultValue={b.suppliers?.account_no ?? ""} onBlur={async (e) => { if (b.supplier_id) await backOfficeRepo.updateSupplier(b.supplier_id, { account_no: e.target.value }); qc.invalidateQueries({ queryKey: [keys.payroll] }); }} />])} />
        <Button onClick={() => exportAba("Bills", data.bills.map((b) => ({ bsb: b.suppliers?.bsb ?? "", account: b.suppliers?.account_no ?? "", name: b.suppliers?.account_name || b.suppliers?.name || "Supplier", amount: Number(b.amount) + Number(b.tax), reference: b.bill_no ?? "Bill" })))}>Bills ABA file</Button>
      </div>
    </>
  );
}
