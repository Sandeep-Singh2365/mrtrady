import { describe, it, expect } from "vitest";
import { isVisible, missingRequired, pruneHidden, type CField } from "./conditionalForms";

const gas: CField[] = [
  { key: "leak", label: "Gas leak detected", kind: "yesno", rules: { required: true } },
  { key: "photo", label: "Photo of leak", kind: "photo", rules: { showIf: { field: "leak", equals: "yes" }, required: true } },
  { key: "reading", label: "Pressure test reading", kind: "number", rules: { requiredIf: { field: "leak", equals: "yes" } } },
];

describe("conditional forms", () => {
  it("hides the photo until leak = yes", () => {
    expect(isVisible(gas[1]!, { leak: "no" })).toBe(false);
    expect(isVisible(gas[1]!, { leak: "yes" })).toBe(true);
  });
  it("leak = yes requires photo and reading", () => {
    expect(missingRequired(gas, { leak: "yes" })).toEqual(["Photo of leak", "Pressure test reading"]);
  });
  it("leak = no needs nothing else", () => { expect(missingRequired(gas, { leak: "no" })).toEqual([]); });
  it("drops answers on hidden branches", () => { expect(pruneHidden(gas, { leak: "no", photo: "x" })).toEqual({ leak: "no" }); });
});
