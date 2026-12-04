// Shared businessExport types and rules (API repository + web app).
import { fetchAll } from "./results";

export const EXPORT_TABLES = ["clients", "client_sites", "jobs", "job_notes", "job_materials", "quotes", "quote_lines", "invoices", "invoice_lines", "payments", "credit_notes", "expenses", "bills", "items", "purchase_orders", "timesheets", "client_assets", "contracts", "certificates", "subcontractor_bills", "requests", "feedback", "activity_log"] as const;
