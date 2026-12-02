/** Accounting ledgers and business reports (complete datasets for totals/exports). */
import { supabase } from "@/integrations/supabase/client";

export const financeRepo = {
  arInvoices: (a: number, b: number) => supabase.from("invoices").select("id,invoice_no,status,issue_date,due_date,tax_rate,discount,clients(name),invoice_lines(qty,unit_price),payments(amount),credit_notes(amount)").neq("status", "void").range(a, b),
  payments: (a: number, b: number) => supabase.from("payments").select("*, invoices(invoice_no, clients(name))").order("paid_at", { ascending: false }).range(a, b),
  creditNotes: (a: number, b: number) => supabase.from("credit_notes").select("*, invoices(invoice_no)").order("issued_at", { ascending: false }).range(a, b),
  bills: (a: number, b: number) => supabase.from("bills").select("*, suppliers(name)").order("issue_date", { ascending: false }).range(a, b),
  expenses: (a: number, b: number) => supabase.from("expenses").select("*, jobs(job_no,title)").order("spent_on", { ascending: false }).range(a, b),
  suppliers: () => supabase.from("suppliers").select("*").order("name"),
  insertLedger: (table: "payments" | "credit_notes" | "bills" | "expenses" | "suppliers", row: Record<string, unknown>) => supabase.from(table).insert(row as never),
  deleteLedger: (table: "payments" | "credit_notes" | "bills" | "expenses" | "suppliers", id: string) => supabase.from(table).delete().eq("id", id),
  markBillPaid: (id: string, paidAt: string) => supabase.from("bills").update({ paid_at: paidAt }).eq("id", id),
  reportInvoices: (a: number, b: number) => supabase.from("invoices").select("id,issue_date,status,tax_rate,discount,job_id,client_id,clients(name),invoice_lines(qty,unit_price)").in("status", ["sent", "paid"]).range(a, b),
  summary: (from: string, to: string) => supabase.rpc("report_summary", { _from: from, _to: to }),
  quoteStatuses: () => supabase.from("quotes").select("status"),
  reportJobs: (a: number, b: number) => supabase.from("jobs").select("id,job_no,title,status,assigned_to,lead_source,client_id,profiles!jobs_assigned_to_fkey(full_name)").range(a, b),
  timeEntries: (a: number, b: number) => supabase.from("job_time_entries").select("job_id,started_at,ended_at").range(a, b),
  jobExpenses: (a: number, b: number) => supabase.from("expenses").select("job_id,amount").range(a, b),
  feedback: (a: number, b: number) => supabase.from("feedback").select("rating,comment,created_at,job_id,jobs(job_no,title)").order("created_at", { ascending: false }).range(a, b),
  jobMaterials: () => supabase.from("job_materials").select("job_id,qty,cost_price"),
  jobBills: (a: number, b: number) => supabase.from("bills").select("job_id,amount").not("job_id", "is", null).range(a, b),
  reportTimesheets: (a: number, b: number) => supabase.from("timesheets").select("user_id,clock_in,clock_out,break_minutes,profiles(full_name)").range(a, b),
  clientSources: () => supabase.from("clients").select("id,lead_source"),
};
