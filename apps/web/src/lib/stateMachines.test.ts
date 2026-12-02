import { describe, expect, it } from "vitest";
import { assertTransition, canTransition, nextStatuses } from "./stateMachines";

describe("record state machines", () => {
  it("keeps existing invoice transitions intact", () => {
    expect(canTransition("invoice", "sent", "paid")).toBe(true);
    expect(canTransition("invoice", "paid", "void")).toBe(false);
  });
  it("requires stock receipt before supplier billing", () => {
    expect(canTransition("purchase_order", "sent", "received")).toBe(true);
    expect(canTransition("purchase_order", "received", "billed")).toBe(true);
    expect(canTransition("purchase_order", "sent", "billed")).toBe(false);
  });
  it("never moves a paid subcontractor bill backwards", () => {
    expect(canTransition("subcontractor_bill", "approved", "paid")).toBe(true);
    expect(nextStatuses("subcontractor_bill", "paid")).toEqual([]);
  });
  it("allows a completed campaign to be sent again, not skipped to draft", () => {
    expect(nextStatuses("campaign", "completed")).toEqual(["sending"]);
    expect(canTransition("campaign", "completed", "draft")).toBe(false);
  });
  it("pauses and resumes a service plan", () => {
    expect(canTransition("service_plan", "active", "paused")).toBe(true);
    expect(canTransition("service_plan", "paused", "active")).toBe(true);
  });
  it("does not sign a draft contract before sending it", () => {
    expect(canTransition("contract", "draft", "signed")).toBe(false);
    expect(canTransition("contract", "sent", "signed")).toBe(true);
  });
  it("rejects invalid transitions with a useful error", () => {
    expect(() => assertTransition("quote", "accepted", "declined")).toThrow("can't become declined");
  });
});
