// Cache-key helpers: stable hashing, prefix matching and structural sharing.

export type QueryKey = readonly unknown[];

const isPlainObject = (o: unknown): o is Record<string, unknown> => {
  if (Object.prototype.toString.call(o) !== "[object Object]") return false;
  const proto = Object.getPrototypeOf(o);
  return proto === null || proto === Object.prototype;
};

/** Same key -> same string, whatever the order of object properties. */
export function hashKey(key: QueryKey): string {
  return JSON.stringify(key, (_, v) =>
    isPlainObject(v) ? Object.keys(v).sort().reduce<Record<string, unknown>>((r, k) => { r[k] = v[k]; return r; }, {}) : v,
  );
}

/** True when `filter` is a prefix of `key` (objects match when every property of the filter matches). */
export function partialMatchKey(key: QueryKey, filter: QueryKey): boolean {
  return partialDeepEqual(key, filter);
}

function partialDeepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a && b && typeof a === "object" && typeof b === "object") {
    return Object.keys(b).every((k) => partialDeepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
  }
  return false;
}

/**
 * Returns `prev` (or parts of it) wherever `next` is deep-equal, so unchanged data keeps its identity and
 * components/effects depending on it don't re-run after a refetch that changed nothing.
 */
export function replaceEqualDeep<T>(prev: unknown, next: T): T {
  if (prev === next) return prev as T;
  const array = Array.isArray(prev) && Array.isArray(next);
  if (array || (isPlainObject(prev) && isPlainObject(next))) {
    const p = prev as Record<string, unknown>;
    const n = next as Record<string, unknown>;
    const prevKeys = array ? (prev as unknown[]) : Object.keys(p);
    const nextKeys = array ? (next as unknown[]) : Object.keys(n);
    const prevSize = prevKeys.length;
    const nextSize = nextKeys.length;
    const copy: Record<string, unknown> | unknown[] = array ? [] : {};
    let equalItems = 0;
    for (let i = 0; i < nextSize; i++) {
      const k = array ? i : (nextKeys[i] as string);
      const pv = p[k as string];
      const nv = n[k as string];
      if ((!array && !Object.prototype.hasOwnProperty.call(p, k)) || (array && i >= prevSize)) {
        (copy as Record<string, unknown>)[k as string] = nv;
        continue;
      }
      if (pv === nv && (pv === null || typeof pv !== "object" || (pv as unknown) === undefined)) {
        (copy as Record<string, unknown>)[k as string] = pv;
        equalItems++;
        continue;
      }
      const shared = replaceEqualDeep(pv, nv);
      (copy as Record<string, unknown>)[k as string] = shared;
      if (shared === pv && pv !== undefined) equalItems++;
    }
    return (prevSize === nextSize && equalItems === prevSize ? prev : copy) as T;
  }
  return next;
}

export function shallowEqualObjects(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  if (a === b) return true;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => a[k] === b[k]);
}
