import { describe, expect, it } from "vitest";
import { BRAND_FOOTER, deviceLink, sendBody, sendSubject } from "./sendTemplates";

const ctx = { kind: "quote" as const, clientName: "Priya Sharma", businessName: "Splash Plumbing", number: "Q-12", total: "$330.00", link: "https://x.app/q/abc" };

describe("send templates", () => {
  it("subject names the business and document", () => expect(sendSubject(ctx)).toBe("Splash Plumbing — Quote Q-12"));
  it("email body has the link and the Mr Trady footer", () => { const b = sendBody(ctx, "email"); expect(b).toContain("https://x.app/q/abc"); expect(b).toContain(BRAND_FOOTER); expect(b.startsWith("Hi Priya,")).toBe(true); });
  it("sms body is signed via Mr Trady", () => expect(sendBody(ctx, "sms")).toContain("— Splash Plumbing via Mr Trady"));
  it("invoice body includes due date", () => expect(sendBody({ ...ctx, kind: "invoice", due: "12 Dec" }, "sms")).toContain("due 12 Dec"));
  it("device fallback builds mailto and sms links", () => {
    expect(deviceLink("email", "a@b.com", "S", "B")).toBe("mailto:a%40b.com?subject=S&body=B");
    expect(deviceLink("sms", "0400 111 333", "S", "Hi")).toBe("sms:0400111333?&body=Hi");
  });
});
