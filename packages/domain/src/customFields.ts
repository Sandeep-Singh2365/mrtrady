// Shared customFields types and rules (API repository + web app).


export type Entity = "job" | "client" | "quote" | "invoice" | "asset" | "site" | "supplier" | "project" | "staff" | "item" | "subcontractor_bill";
export const CUSTOM_FIELD_TABLE = { job: "jobs", client: "clients", quote: "quotes", invoice: "invoices", asset: "client_assets", site: "client_sites", supplier: "suppliers", project: "projects", staff: "profiles", item: "items", subcontractor_bill: "subcontractor_bills" } as const;
export const CUSTOM_FIELD_ENTITIES = Object.keys(CUSTOM_FIELD_TABLE) as Entity[];
