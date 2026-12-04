/** Accounting ledgers and business reports (complete datasets for totals/exports). */
// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/finance.ts
import { db } from "../../data-access/request-db";

export const financeRepo = {
  arInvoices: async (a: number, b: number) => await db.from("invoices").select("id,invoice_no,status,issue_date,due_date,tax_rate,discount,clients(name),invoice_lines(qty,unit_price),payments(amount),credit_notes(amount)").neq("status", "void").range(a, b),
  payments: async (a: number, b: number) => await db.from("payments").select("*, invoices(invoice_no, clients(name))").order("paid_at", { ascending: false }).range(a, b),
  creditNotes: async (a: number, b: number) => await db.from("credit_notes").select("*, invoices(invoice_no)").order("issued_at", { ascending: false }).range(a, b),
  bills: async (a: number, b: number) => await db.from("bills").select("*, suppliers(name)").order("issue_date", { ascending: false }).range(a, b),
  expenses: async (a: number, b: number) => await db.from("expenses").select("*, jobs(job_no,title)").order("spent_on", { ascending: false }).range(a, b),
  suppliers: async () => await db.from("suppliers").select("*").order("name"),
  insertLedger: async (table: "payments" | "credit_notes" | "bills" | "expenses" | "suppliers", row: Record<string, unknown>) => await db.from(table).insert(row as never),
  deleteLedger: async (table: "payments" | "credit_notes" | "bills" | "expenses" | "suppliers", id: string) => await db.from(table).delete().eq("id", id),
  markBillPaid: async (id: string, paidAt: string) => await db.from("bills").update({ paid_at: paidAt }).eq("id", id),
  reportInvoices: async (a: number, b: number) => await db.from("invoices").select("id,issue_date,status,tax_rate,discount,job_id,client_id,clients(name),invoice_lines(qty,unit_price)").in("status", ["sent", "paid"]).range(a, b),
  summary: async (from: string, to: string) => await db.rpc("report_summary", { _from: from, _to: to }),
  quoteStatuses: async () => await db.from("quotes").select("status"),
  reportJobs: async (a: number, b: number) => await db.from("jobs").select("id,job_no,title,status,assigned_to,lead_source,client_id,profiles!jobs_assigned_to_fkey(full_name)").range(a, b),
  timeEntries: async (a: number, b: number) => await db.from("job_time_entries").select("job_id,started_at,ended_at").range(a, b),
  jobExpenses: async (a: number, b: number) => await db.from("expenses").select("job_id,amount").range(a, b),
  feedback: async (a: number, b: number) => await db.from("feedback").select("rating,comment,created_at,job_id,jobs(job_no,title)").order("created_at", { ascending: false }).range(a, b),
  jobMaterials: async () => await db.from("job_materials").select("job_id,qty,cost_price"),
  jobBills: async (a: number, b: number) => await db.from("bills").select("job_id,amount").not("job_id", "is", null).range(a, b),
  reportTimesheets: async (a: number, b: number) => await db.from("timesheets").select("user_id,clock_in,clock_out,break_minutes,profiles(full_name)").range(a, b),
  clientSources: async () => await db.from("clients").select("id,lead_source"),
};
