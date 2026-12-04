import { addMonths, addWeeks, differenceInCalendarDays, format } from "date-fns";
import { calcTotals, type Line } from "./money";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Amount still owed on an invoice after payments and credit notes. */
export function invoiceBalance(
  lines: Line[],
  taxRate: number | string,
  payments: { amount: number | string }[] = [],
  credits: { amount: number | string }[] = [],
  discount: number | string = 0,
) {
  const { total } = calcTotals(lines, taxRate, discount);
  const paid = round2(payments.reduce((s, p) => s + Number(p.amount || 0), 0));
  const credited = round2(credits.reduce((s, c) => s + Number(c.amount || 0), 0));
  const balance = round2(total - paid - credited);
  return { total, paid, credited, balance, fullyPaid: total > 0 && balance <= 0 };
}

/** A card-terminal charge must be positive and no more than what is still owed. */
export function terminalChargeError(amount: number, balance: number): string | null {
  if (!(amount > 0)) return "Enter an amount above $0";
  if (round2(amount) > round2(balance)) return `Only $${balance.toFixed(2)} is still owed on this invoice`;
  return null;
}

/** Next occurrence date for a recurring job. */
export function nextRecurringDate(from: Date, unit: "week" | "month", every: number) {
  return unit === "month" ? addMonths(from, every) : addWeeks(from, every);
}

/** Overdue invoice reminders go out on these days past due. */
export const OVERDUE_REMINDER_DAYS = [3, 7, 14];
export function overdueReminderDue(dueDate: Date, today: Date) {
  return OVERDUE_REMINDER_DAYS.includes(differenceInCalendarDays(today, dueDate));
}

export type AgingBucket = "current" | "1-30" | "31-60" | "61-90" | "90+";
export function agingBucket(dueDate: Date | null, today: Date): AgingBucket {
  if (!dueDate) return "current";
  const d = differenceInCalendarDays(today, dueDate);
  if (d <= 0) return "current";
  if (d <= 30) return "1-30";
  if (d <= 60) return "31-60";
  if (d <= 90) return "61-90";
  return "90+";
}

/** Fill {{placeholders}} in a message template. */
export function renderTemplate(body: string, vars: Record<string, string | number | null | undefined>) {
  return body.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars[k] ?? ""));
}

/** Profit and loss: income ex-tax minus costs ex-tax. */
export function profitAndLoss(incomeExTax: number, costsExTax: number) {
  return { income: round2(incomeExTax), costs: round2(costsExTax), profit: round2(incomeExTax - costsExTax) };
}

/** One CSV cell, quoted when needed; text starting with = + - @ (or tab/CR) is prefixed with ' so spreadsheets never run it as a formula. Plain numbers are left alone. */
export function csvCell(v: unknown) {
  let s = v == null ? "" : String(v);
  if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]!);
  return [cols.map(csvCell).join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n");
}

export function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  const blob = new Blob([toCsv(rows)], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}-${format(new Date(), "yyyy-MM-dd")}.csv`;
  a.click();
}

/** Low stock = tracked item at or below its reorder level. */
export function isLowStock(i: { track_stock: boolean; stock_qty: number | string; reorder_level: number | string }) {
  return i.track_stock && Number(i.stock_qty) <= Number(i.reorder_level);
}

/** Hours worked on a timesheet entry, minus breaks. Open entries count up to `now`. */
export function timesheetHours(t: { clock_in: string; clock_out: string | null; break_minutes: number }, now = new Date()) {
  const end = t.clock_out ? new Date(t.clock_out).getTime() : now.getTime();
  const mins = Math.max(0, (end - new Date(t.clock_in).getTime()) / 60000 - (t.break_minutes || 0));
  return round2(mins / 60);
}

/** Job profit = invoiced ex-tax minus costs (expenses, bills, material cost, labour cost). */
export function jobProfit(incomeExTax: number, costs: number) {
  const profit = round2(incomeExTax - costs);
  return { profit, margin: incomeExTax > 0 ? round2((profit / incomeExTax) * 100) : 0 };
}

/** Jobs ready for batch invoicing: completed and not yet invoiced. */
export function readyToInvoice<T extends { status: string; id: string }>(jobs: T[], invoicedJobIds: Set<string>) {
  return jobs.filter((j) => j.status === "completed" && !invoicedJobIds.has(j.id));
}
