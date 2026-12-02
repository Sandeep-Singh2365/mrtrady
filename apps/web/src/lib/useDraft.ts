import { useEffect, useRef, useState } from "react";
import { useMe } from "@/lib/auth";

/** Pure helpers (tested): drafts are scoped to the signed-in user and active business. */
export const draftKey = (user: string, org: string, name: string) => `mt_draft:${user}:${org}:${name}`;
export const draftIndexKey = (user: string, org: string) => `mt_drafts:${user}:${org}`;
export const DRAFT_TTL_MS = 30 * 24 * 3600 * 1000;
export type DraftMeta = { name: string; label: string; path: string; at: number };

export function isMeaningful(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (typeof value === "number") return value !== 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.values(value as Record<string, unknown>).some(isMeaningful);
  return Boolean(value);
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const readIndex = (s: Store, idx: string): DraftMeta[] => { try { return JSON.parse(s.getItem(idx) ?? "[]") as DraftMeta[]; } catch { return []; } };

/** Unfinished work for this user + business, newest first; expired drafts are dropped. */
export function listDrafts(s: Store, user: string, org: string, now = Date.now()): DraftMeta[] {
  const idx = draftIndexKey(user, org);
  const all = readIndex(s, idx);
  const live = all.filter((d) => now - d.at < DRAFT_TTL_MS && s.getItem(draftKey(user, org, d.name)) != null);
  for (const d of all) if (!live.includes(d)) s.removeItem(draftKey(user, org, d.name));
  if (live.length !== all.length) s.setItem(idx, JSON.stringify(live));
  return live.sort((a, b) => b.at - a.at);
}
export function rememberDraft(s: Store, user: string, org: string, meta: DraftMeta) {
  const idx = draftIndexKey(user, org);
  s.setItem(idx, JSON.stringify([meta, ...readIndex(s, idx).filter((d) => d.name !== meta.name)].slice(0, 30)));
}
export function forgetDraft(s: Store, user: string, org: string, name: string) {
  s.removeItem(draftKey(user, org, name));
  const idx = draftIndexKey(user, org);
  s.setItem(idx, JSON.stringify(readIndex(s, idx).filter((d) => d.name !== name)));
}

/**
 * Auto-saved form draft: typing is kept (per user + business) when the form is closed, the user
 * goes back or starts something else, and restored next time. Call clear() after a successful save.
 * With a label, the draft is listed under "+ New → Unfinished" so it can be resumed from anywhere.
 */
export function useDraft<T>(name: string, initial: T, opts: { ignore?: (keyof T)[]; label?: string | undefined; path?: string | undefined } = {}) {
  const { data: me } = useMe();
  const [value, setValue] = useState<T>(initial);
  const [restored, setRestored] = useState(false);
  const scope = me?.id ? { user: me.id, org: String(me.orgId ?? "none") } : null;
  const key = scope ? draftKey(scope.user, scope.org, name) : null;
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!key || loadedFor.current === key) return;
    loadedFor.current = key;
    const raw = localStorage.getItem(key);
    if (!raw) return;
    try { const saved = JSON.parse(raw) as T; if (isMeaningful(saved) && JSON.stringify(saved) !== JSON.stringify(initial)) { setValue((v) => (typeof initial === "object" && initial !== null && !Array.isArray(initial) ? { ...v, ...saved } : saved)); setRestored(true); } } catch { /* ignore broken draft */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!key || !scope || loadedFor.current !== key) return;
    let toSave: unknown = value;
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      const o = { ...value } as Record<string, unknown>;
      for (const k of opts.ignore ?? []) delete o[k as string];
      toSave = o;
    }
    const unchanged = JSON.stringify(value) === JSON.stringify(initial);
    if (!unchanged && isMeaningful(toSave)) {
      localStorage.setItem(key, JSON.stringify(toSave));
      if (opts.label) rememberDraft(localStorage, scope.user, scope.org, { name, label: opts.label, path: opts.path ?? (typeof window !== "undefined" ? window.location.pathname + window.location.search : "/"), at: Date.now() });
    } else forgetDraft(localStorage, scope.user, scope.org, name);
  }, [value, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const clear = () => { if (scope) forgetDraft(localStorage, scope.user, scope.org, name); setValue(initial); setRestored(false); };
  return { value, setValue, clear, restored };
}

/** Unfinished drafts for the signed-in person in the active business. */
export function useDraftList(refreshKey: unknown) {
  const { data: me } = useMe();
  const [list, setList] = useState<DraftMeta[]>([]);
  useEffect(() => {
    if (!me?.id) return;
    setList(listDrafts(localStorage, me.id, String(me.orgId ?? "none")));
  }, [me?.id, me?.orgId, refreshKey]);
  const discard = (name: string) => { if (!me?.id) return; forgetDraft(localStorage, me.id, String(me.orgId ?? "none"), name); setList((l) => l.filter((d) => d.name !== name)); };
  return { list, discard };
}
