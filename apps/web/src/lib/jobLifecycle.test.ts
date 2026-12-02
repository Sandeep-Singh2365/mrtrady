import { describe, expect, it } from "vitest";
import { nextAction, stepIndex } from "@/lib/jobLifecycle";

const office = { scheduled: true, office: true, onSite: false, canInvoice: true };
const tech = { scheduled: true, office: false, onSite: false, canInvoice: false };

describe("job next step", () => {
  it("a quote job is booked in by the office", () => expect(nextAction("quote", office)?.kind).toBe("book"));
  it("an unscheduled booked job asks the office to schedule it", () => expect(nextAction("work_order", { ...office, scheduled: false })?.kind).toBe("schedule"));
  it("a scheduled booked job asks to check in and start", () => expect(nextAction("work_order", office)?.kind).toBe("start"));
  it("a technician on a booked job is told to start, never to schedule", () => expect(nextAction("work_order", { ...tech, scheduled: false })?.kind).toBe("start"));
  it("in-progress jobs are completed next", () => expect(nextAction("in_progress", tech)?.kind).toBe("complete"));
  it("completed jobs are invoiced by someone allowed to invoice", () => {
    expect(nextAction("completed", office)?.kind).toBe("invoice");
    expect(nextAction("completed", tech)).toBeNull();
  });
  it("invoiced jobs wait for payment", () => expect(nextAction("invoiced", office)?.kind).toBe("payment"));
  it("paid jobs have nothing left to do", () => expect(nextAction("paid", office)).toBeNull());
  it("progress steps run Quote → Paid and cancelled shows none", () => {
    expect(stepIndex("quote")).toBe(0);
    expect(stepIndex("paid")).toBe(5);
    expect(stepIndex("cancelled")).toBe(-1);
  });
});
