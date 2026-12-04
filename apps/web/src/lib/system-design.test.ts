import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { canTransition, nextStatuses } from "@mrtrady/domain/stateMachines";
import { nextStatuses as suggestedJobMoves, type JobStatus } from "@mrtrady/domain/money";
import { isConflict } from "@mrtrady/domain/offline-rules";
import { resolvePerm } from "./permissions";
import { DOCUMENTS, TAX_RULES } from "./documents";
import { fieldType } from "./fieldTypes";
import { safeTerm } from "./repos/clients";

describe("status rules", () => {
  it("a paid invoice can only be reopened to sent", () => {
    expect(nextStatuses("invoice", "paid")).toEqual(["sent"]);
    expect(canTransition("invoice", "paid", "void")).toBe(false);
  });
  it("an accepted quote cannot be declined directly", () => {
    expect(canTransition("quote", "accepted", "declined")).toBe(false);
  });
  it("a cancelled job cannot jump to invoiced", () => {
    expect(canTransition("job", "cancelled", "invoiced")).toBe(false);
  });
  it("every suggested job button is an allowed move", () => {
    for (const from of ["quote", "work_order", "in_progress", "completed", "invoiced", "paid", "cancelled"] as JobStatus[])
      for (const to of suggestedJobMoves(from)) expect(canTransition("job", from, to)).toBe(true);
  });
});

describe("offline conflicts", () => {
  it("flags a server change made after the phone's copy", () => {
    expect(isConflict("2026-11-04T10:00:01Z", "2026-11-04T10:00:00Z")).toBe(true);
  });
  it("does not flag an unchanged record", () => {
    expect(isConflict("2026-11-04T10:00:00Z", "2026-11-04T10:00:00Z")).toBe(false);
  });
});

describe("permission defaults (mirrored by has_permission in the database)", () => {
  it("office staff cannot manage staff by default", () => expect(resolvePerm("office", "manage_staff")).toBe(false));
  it("field staff can take payments by default", () => expect(resolvePerm("staff", "take_payments")).toBe(true));
  it("subcontractors can only complete jobs", () => expect(resolvePerm("subcontractor", "see_prices")).toBe(false));
});

describe("single schema source", () => {
  it("no app code imports Drizzle ORM models", () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : []; });
    const offenders = walk("src").filter((f) => /from ["']drizzle-orm/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("purchase order and subcontractor bill status rules", () => {
  it("a received PO can only be billed", () => expect(nextStatuses("purchase_order", "received")).toEqual(["billed"]));
  it("a billed PO is final", () => expect(canTransition("purchase_order", "billed", "draft")).toBe(false));
  it("a draft PO cannot be billed before receiving", () => expect(canTransition("purchase_order", "draft", "billed")).toBe(false));
  it("an approved subcontractor bill cannot be rejected", () => expect(canTransition("subcontractor_bill", "approved", "rejected")).toBe(false));
  it("a rejected subcontractor bill can be resubmitted", () => expect(canTransition("subcontractor_bill", "rejected", "submitted")).toBe(true));
});

describe("document strategies", () => {
  it("invoice totals with AU GST 10%", () => expect(DOCUMENTS.invoice.totals([{ qty: 2, unit_price: 50 }], TAX_RULES["gst_au"]!.rate).total).toBe(110));
  it("NZ GST is 15%", () => expect(DOCUMENTS.quote.totals([{ qty: 1, unit_price: 100 }], TAX_RULES["gst_nz"]!.rate).tax).toBe(15));
  it("only invoices print a payment slip", () => expect(Object.values(DOCUMENTS).filter((d) => d.showPaymentSlip).map((d) => d.type)).toEqual(["invoice"]));
  it("credit notes reduce the balance", () => expect(DOCUMENTS.credit_note.sign).toBe(-1));
});

describe("custom field types", () => {
  it("checkbox displays Yes/No", () => expect(fieldType("checkbox").display(true)).toBe("Yes"));
  it("unknown types fall back to text", () => expect(fieldType("nope").display(5)).toBe("5"));
});

describe("client search", () => {
  it("strips filter-breaking characters", () => expect(safeTerm(" a,b(c)%_ ")).toBe("a b c"));
});

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
describe("architecture guards", () => {
  it("no hand-written cache key strings (use keys/qk from queryKeys.ts)", () => {
    const bad = walk("src").filter((p) => /\.tsx?$/.test(p) && !p.endsWith("queryKeys.ts") && !p.includes(".test.")).filter((p) => /queryKey: \["/.test(readFileSync(p, "utf8")));
    expect(bad).toEqual([]);
  });
  it("no screen loads the whole client list", () => {
    const bad = walk("src").filter((p) => /\.tsx?$/.test(p) && !p.includes(".test.")).filter((p) => /useClients\(|useJobs\(/.test(readFileSync(p, "utf8")));
    expect(bad).toEqual([]);
  });
  it("custom fields and pickers use repositories, not the database client", () => {
    for (const f of ["src/components/CustomFields.tsx", "src/components/ClientPicker.tsx", "src/lib/documents.ts", "src/lib/fieldTypes.tsx"])
      expect(readFileSync(f, "utf8")).not.toMatch(/@\/lib\/api\/(http|rpc)|\.from\(\s*["'][a-z_]+["']/);
  });
});
