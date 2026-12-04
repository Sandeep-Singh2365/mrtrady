import { describe, expect, it } from "vitest";
import { canReplay, stableInsertValues } from "./offline-rules";

describe("offline recovery", () => {
  it("never replays another person's queued changes", () => {
    expect(canReplay({ userId: "alice", orgId: "business-a" }, { userId: "bob", orgId: "business-a" })).toBe(false);
  });
  it("never replays changes into a different active business", () => {
    expect(canReplay({ userId: "alice", orgId: "business-b" }, { userId: "alice", orgId: "business-a" })).toBe(false);
    expect(canReplay({ userId: "alice", orgId: "business-a" }, { userId: "alice", orgId: "business-a" })).toBe(true);
  });
  it("blocks legacy operations without known ownership", () => {
    expect(canReplay({ userId: "alice", orgId: "business-a" }, {})).toBe(false);
  });
  it("keeps the same record id on every retry", () => {
    const values = stableInsertValues({ body: "note" }, "stable-id", "business-a");
    expect(stableInsertValues(values, "another-id", "business-a")).toEqual({ body: "note", id: "stable-id", org_id: "business-a" });
  });
});
import { syncStatus } from "./offline-rules";
describe("syncStatus", () => {
  it("shows offline first, then syncing, then problems over pending", () => {
    expect(syncStatus({ online: false, pending: 2, failed: 1, syncing: true })).toBe("offline");
    expect(syncStatus({ online: true, pending: 2, failed: 1, syncing: true })).toBe("syncing");
    expect(syncStatus({ online: true, pending: 2, failed: 1, syncing: false })).toBe("problem");
    expect(syncStatus({ online: true, pending: 2, failed: 0, syncing: false })).toBe("pending");
    expect(syncStatus({ online: true, pending: 0, failed: 0, syncing: false })).toBe("synced");
  });
});
