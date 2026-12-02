import { supabase } from "@/integrations/supabase/client";
import { fetchAll } from "@/lib/data";

export const EXPORT_TABLES = ["clients", "client_sites", "jobs", "job_notes", "job_materials", "quotes", "quote_lines", "invoices", "invoice_lines", "payments", "credit_notes", "expenses", "bills", "items", "purchase_orders", "timesheets", "client_assets", "contracts", "certificates", "subcontractor_bills", "requests", "feedback", "activity_log"] as const;
export const businessExportRepo = {
  table: (table: (typeof EXPORT_TABLES)[number]) => fetchAll((a, b) => supabase.from(table as never).select("*").order("id" as never).range(a, b) as never, 200000),
};
