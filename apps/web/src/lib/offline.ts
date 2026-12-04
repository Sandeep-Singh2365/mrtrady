// Offline outbox: field work saved with no signal is kept on the device and sent when back online.
import { get, update } from "idb-keyval";
import { files } from "@/lib/api/files";
import { workspaceRepo } from "@/lib/repos/workspace";
import { canReplay, stableInsertValues, type OutboxScope } from "@mrtrady/domain/offline-rules";

type Payload =
  | { id: string; kind: "insert" | "update"; table: "job_notes" | "job_forms" | "job_materials" | "job_photos" | "activity_log"; values: Record<string, unknown>; match?: { id: string }; baseUpdatedAt?: string | null }
  | { id: string; kind: "photo"; jobId: string; path: string; blob: Blob; contentType: string; tag?: string | null };
type Op = Payload & { userId?: string; orgId?: string; createdAt?: string; error?: string | undefined; conflict?: boolean };
type SaveInput = Omit<Extract<Payload, { kind: "insert" | "update" }>, "id"> | Omit<Extract<Payload, { kind: "photo" }>, "id">;

const KEY = "mr-trady-outbox";
const listeners = new Set<(n: number) => void>();
let identity: OutboxScope | null = null;
export function setOutboxIdentity(scope: OutboxScope | null) { identity = scope; void notify(); }
const notify = async () => { const n = (await listOutbox()).length; listeners.forEach((l) => l(n)); };
const read = async () => ((await get<Op[]>(KEY)) ?? []);
const newId = () => crypto.randomUUID();
export async function listOutbox() {
  return (await read()).filter((op) => canReplay(identity, op)).map((op) => ({ id: op.id, kind: op.kind, label: op.kind === "photo" ? "Job photo" : op.table.replaceAll("_", " "), createdAt: op.createdAt, error: op.error, conflict: !!op.conflict }));
}
export async function dropOutboxItem(id: string) {
  await update<Op[]>(KEY, (ops) => (ops ?? []).filter((op) => op.id !== id || !canReplay(identity, op)));
  await notify();
}

/** Conflict resolution: "mine" re-sends the change over the newer server version, "theirs" discards it. */
export async function resolveConflict(id: string, keep: "mine" | "theirs") {
  if (keep === "theirs") return dropOutboxItem(id);
  await update<Op[]>(KEY, (ops) => (ops ?? []).map((op) => op.id === id && canReplay(identity, op) && op.kind === "update" ? { ...op, baseUpdatedAt: null, conflict: false, error: undefined } : op));
  await notify();
  return replayOutbox();
}

export const onOutboxChange = (fn: (n: number) => void) => { listeners.add(fn); notify(); return () => { listeners.delete(fn); }; };
const isNetworkError = (e: { message?: string } | null) => !!e && /fetch|network|offline|Failed to/i.test(e.message ?? "");

async function enqueue(op: Op) { await update<Op[]>(KEY, (ops) => [...(ops ?? []), op]); await notify(); }

async function run(op: Op): Promise<{ message: string; conflict?: boolean } | null> {
  if (!op.orgId) return { message: "The business for this saved change is missing" };
  if (op.kind === "photo") {
    const up = await files.from("job-files").upload(op.path, op.blob, { contentType: op.contentType, upsert: true });
    if (up.error && !/exists/i.test(up.error.message)) return up.error;
    const r = await workspaceRepo.outboxPhoto({ id: op.id, org_id: op.orgId, job_id: op.jobId, path: op.path, tag: op.tag ?? null });
    return r.error;
  }
  if (op.kind === "update" && !op.match?.id) return { message: "The record to update is missing" };
  if (op.kind === "insert") return (await workspaceRepo.outboxWrite({ kind: "insert", table: op.table, values: op.values })).error;
  // The API only overwrites if nobody changed the record since this phone last saw it (optimistic concurrency).
  const r = await workspaceRepo.outboxWrite({ kind: "update", table: op.table, id: op.match!.id, values: op.values, baseUpdatedAt: op.baseUpdatedAt ?? null });
  if (!r.error) lastUpdatedAt.set(op.match!.id, r.updatedAt ?? null);
  return r.error;
}
const lastUpdatedAt = new Map<string, string | null>();

/** Save now if possible; otherwise keep it on the device. Returns "saved", "queued", or an error message. */
export async function saveOrQueue(op: SaveInput): Promise<"saved" | "queued" | string> {
  const scope = identity;
  if (!scope) return "Sign in and select a business before saving offline work";
  const id = newId();
  const full = { ...op, id, ...scope, createdAt: new Date().toISOString() } as Op;
  if (full.kind === "insert") full.values = stableInsertValues(full.values, id, scope.orgId);
  if (typeof navigator !== "undefined" && !navigator.onLine) { await enqueue(full); void import("@/lib/pwa").then((m) => m.requestOutboxSync()); return "queued"; }
  try {
    const err = await run(full);
    if (!err) return "saved";
    if (isNetworkError(err)) { await enqueue(full); void import("@/lib/pwa").then((m) => m.requestOutboxSync()); return "queued"; }
    return err.message;
  } catch {
    await enqueue(full);
    return "queued";
  }
}

let replaying = false;
const syncListeners = new Set<(syncing: boolean) => void>();
export const onSyncing = (fn: (syncing: boolean) => void) => { syncListeners.add(fn); return () => { syncListeners.delete(fn); }; };
const setSyncing = (v: boolean) => { replaying = v; syncListeners.forEach((l) => l(v)); };
/** Send everything waiting on the device, in order. Stops at the first network failure. */
export async function replayOutbox() {
  if (replaying || (typeof navigator !== "undefined" && !navigator.onLine)) return 0;
  setSyncing(true);
  let sent = 0;
  try {
    const who = await workspaceRepo.identity().catch(() => null);   // offline: try later
    if (!who || !who.ok || who.userId !== identity?.userId || who.orgId !== identity?.orgId) return 0;
    const scope = identity;
    for (const op of await read()) {
      if (!canReplay(scope, op) || !canReplay(identity, op)) continue;
      let err: { message: string; conflict?: boolean } | null;
      try { err = await run(op); } catch (e) { err = { message: (e as Error).message || "network" }; }
      if (err && isNetworkError(err)) break;
      if (err) {
        await update<Op[]>(KEY, (ops) => (ops ?? []).map((x) => x.id === op.id ? { ...x, error: err.message, conflict: !!err.conflict } : x));
      } else {
        // Later queued edits to the same record were based on what this phone saw, so move their baseline forward.
        const rid = op.kind === "update" ? op.match?.id : undefined;
        const nextBase = rid ? lastUpdatedAt.get(rid) : undefined;
        await update<Op[]>(KEY, (ops) => (ops ?? []).filter((x) => x.id !== op.id).map((x) => rid && nextBase && x.kind === "update" && x.match?.id === rid && x.baseUpdatedAt ? { ...x, baseUpdatedAt: nextBase } : x));
        sent++;
      }
    }
  } finally { setSyncing(false); await notify(); }
  return sent;
}
