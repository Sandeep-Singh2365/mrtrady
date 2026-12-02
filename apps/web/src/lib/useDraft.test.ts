import { describe, expect, it } from "vitest";
import { draftKey, isMeaningful } from "./useDraft";

describe("drafts", () => {
  it("are scoped to user and business", () => expect(draftKey("u1", "o1", "new-job")).toBe("mt_draft:u1:o1:new-job"));
  it("ignore an empty form", () => expect(isMeaningful({ title: " ", hours: 0, lines: [] })).toBe(false));
  it("keep a form with typing in it", () => expect(isMeaningful({ title: "Leak", lines: [] })).toBe(true));
});

import { listDrafts, rememberDraft, forgetDraft, DRAFT_TTL_MS } from "./useDraft";
function mem() { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; }
describe("unfinished drafts list", () => {
  it("lists drafts newest first and only for the same user + business", () => {
    const s = mem();
    s.setItem(draftKey("u", "o", "a"), "{}"); s.setItem(draftKey("u", "o", "b"), "{}");
    rememberDraft(s, "u", "o", { name: "a", label: "New job", path: "/jobs", at: 1000 });
    rememberDraft(s, "u", "o", { name: "b", label: "New quote", path: "/quotes", at: 2000 });
    expect(listDrafts(s, "u", "o", 3000).map((d) => d.name)).toEqual(["b", "a"]);
    expect(listDrafts(s, "u", "other", 3000)).toEqual([]);
  });
  it("drops drafts older than 30 days", () => {
    const s = mem();
    s.setItem(draftKey("u", "o", "a"), "{}");
    rememberDraft(s, "u", "o", { name: "a", label: "x", path: "/", at: 0 });
    expect(listDrafts(s, "u", "o", DRAFT_TTL_MS + 1)).toEqual([]);
    expect(s.getItem(draftKey("u", "o", "a"))).toBeNull();
  });
  it("forgets a saved draft", () => {
    const s = mem();
    s.setItem(draftKey("u", "o", "a"), "{}");
    rememberDraft(s, "u", "o", { name: "a", label: "x", path: "/", at: 1 });
    forgetDraft(s, "u", "o", "a");
    expect(listDrafts(s, "u", "o", 2)).toEqual([]);
  });
});
