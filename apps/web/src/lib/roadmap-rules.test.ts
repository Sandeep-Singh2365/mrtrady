import { describe, it, expect } from "vitest";
import { bookableSlots, billTo, normaliseTag } from "./booking";
import { geofencePrompt } from "./geofence";
import { rankTechs } from "./dispatchScore";
import { jobSummary } from "./summary";
import { extractFields } from "./ai";

const W = [{ label: "8am – 10am", start: "08:00", end: "10:00" }, { label: "10am – 12pm", start: "10:00", end: "12:00" }];

describe("booking windows", () => {
  const mon7am = new Date(2026, 10, 23, 7, 0); // Monday
  it("skips windows starting within 2 hours", () => {
    const s = bookableSlots(W, [], 2, mon7am, 1);
    expect(s.map((x) => x.label)).toEqual(["10am – 12pm"]);
  });
  it("full window disappears at capacity", () => {
    const s = bookableSlots(W, [{ day: "2026-11-24", win: "8am – 10am", n: 2 }], 2, mon7am, 2);
    expect(s.filter((x) => x.date === "2026-11-24").map((x) => x.label)).toEqual(["10am – 12pm"]);
  });
  it("no weekend slots", () => {
    const sat = new Date(2026, 10, 28, 6, 0);
    expect(bookableSlots(W, [], 2, sat, 2)).toEqual([]);
  });
});

describe("billing client", () => {
  it("invoices go to the bill-to account", () => { expect(billTo({ id: "tenant", billing_client_id: "agent" })).toBe("agent"); });
  it("no bill-to means the client", () => { expect(billTo({ id: "c", billing_client_id: null })).toBe("c"); });
});

describe("photo tags", () => {
  it("unknown tags become Other", () => { expect(normaliseTag("random")).toBe("Other"); expect(normaliseTag("Before")).toBe("Before"); });
});

describe("geofence", () => {
  const site = { lat: -33.8688, lng: 151.2093 };
  it("asks to start within 150 m", () => { expect(geofencePrompt({ lat: -33.8695, lng: 151.2093 }, site, false)).toBe("start"); });
  it("asks to stop beyond 300 m with timer running", () => { expect(geofencePrompt({ lat: -33.874, lng: 151.2093 }, site, true)).toBe("stop"); });
  it("no prompt between 150 and 300 m", () => { expect(geofencePrompt({ lat: -33.8708, lng: 151.2093 }, site, true)).toBeNull(); });
});

describe("smart dispatch", () => {
  const site = { lat: -33.87, lng: 151.21 };
  it("excludes expired licences and prefers the nearer tech", () => {
    const r = rankTechs([
      { id: "far", name: "Far", pos: { lat: -33.95, lng: 151.21 }, busyMinutes: 0, licenceOk: true },
      { id: "near", name: "Near", pos: { lat: -33.871, lng: 151.21 }, busyMinutes: 0, licenceOk: true },
      { id: "x", name: "Expired", pos: site, busyMinutes: 0, licenceOk: false },
    ], site);
    expect(r.map((t) => t.id)).toEqual(["near", "far"]);
  });
});

describe("job summary", () => {
  it("suggests a quote when notes recommend replacement", () => {
    const s = jobSummary({ title: "HWS", minutes: 90, materials: [], notes: ["Recommend replace the tempering valve soon"], forms: [], photos: 2, chemicals: [] });
    expect(s.nextSteps).toContain("Send a follow-up quote for the recommended work");
    expect(s.text).toContain("1.5 h");
  });
  it("uses the form's next inspection date", () => {
    const s = jobSummary({ title: "Termite", minutes: 0, materials: [], notes: [], forms: [{ kind: "as3660", answers: { next_inspection: "2027-11-01" } }], photos: 0, chemicals: [] });
    expect(s.nextSteps).toEqual(["Book re-inspection on 2027-11-01"]);
  });
});

describe("OCR field extraction", () => {
  it("finds total, ABN and serial", () => {
    const f = extractFields("Reece Plumbing ABN 12 345 678 901\nSubtotal $90.00\nTotal $99.00\nS/N: HW-55821");
    expect(f).toMatchObject({ total: 99, abn: "12345678901", serial: "HW-55821" });
  });
});
