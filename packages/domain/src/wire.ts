// Wire format for API calls (browser <-> API): JSON plus the JavaScript values plain JSON loses.
//   Date -> {"$date": iso}      undefined -> {"$undef": 1}      Set -> {"$set": [...]}      Map -> {"$map": [[k, v]...]}
//   Error (incl. database errors) -> {"$error": {name, message, details?, hint?, code?, status?}}
// Positional arguments keep `undefined`, so default parameters still apply on the server.

type Tagged = { $date: string } | { $undef: 1 } | { $set: unknown[] } | { $map: [unknown, unknown][] } | { $error: Record<string, unknown> };

export class WireError extends Error {
  details?: unknown; hint?: unknown; code?: unknown; status?: unknown;
  constructor(fields: Record<string, unknown>) {
    super(String(fields["message"] ?? "Request failed"));
    this.name = String(fields["name"] ?? "Error");
    for (const k of ["details", "hint", "code", "status"] as const) if (fields[k] !== undefined) this[k] = fields[k];
  }
}

function toWire(v: unknown, seen: WeakSet<object>): unknown {
  if (v === undefined) return { $undef: 1 };
  if (v === null || typeof v !== "object") {
    if (typeof v === "bigint") return v.toString();
    if (typeof v === "function" || typeof v === "symbol") throw new TypeError("Functions can't be sent to or from the API");
    if (typeof v === "number" && !Number.isFinite(v)) return null;
    return v;
  }
  if (v instanceof Date) return { $date: Number.isNaN(v.getTime()) ? "invalid" : new Date(v.getTime()).toISOString() };
  if (seen.has(v)) throw new TypeError("Circular value can't be sent to or from the API");
  seen.add(v);
  try {
    if (v instanceof Error) {
      const e = v as Error & Record<string, unknown>;
      const out: Record<string, unknown> = { name: e.name, message: e.message };
      for (const k of ["details", "hint", "code", "status"]) if (e[k] !== undefined) out[k] = toWire(e[k], seen);
      return { $error: out };
    }
    if (v instanceof Set) return { $set: [...v].map((x) => toWire(x, seen)) };
    if (v instanceof Map) return { $map: [...v].map(([k, x]) => [toWire(k, seen), toWire(x, seen)]) };
    if (typeof Blob !== "undefined" && v instanceof Blob) throw new TypeError("Files go through the file API, not data calls");
    if (Array.isArray(v)) return v.map((x) => toWire(x, seen));
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (x !== undefined) out[k] = toWire(x, seen);
    // A database error object (plain {message, code, details, hint}) passes through as a plain object.
    return out;
  } finally {
    seen.delete(v);
  }
}

function fromWire(v: unknown): unknown {
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(fromWire);
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o);
  if (keys.length === 1) {
    const k = keys[0]!;
    const t = o as Tagged;
    if (k === "$date" && typeof (t as { $date: unknown }).$date === "string") {
      const s = (t as { $date: string }).$date;
      return new Date(s === "invalid" ? NaN : s);
    }
    if (k === "$undef") return undefined;
    if (k === "$set" && Array.isArray((t as { $set: unknown }).$set)) return new Set((t as { $set: unknown[] }).$set.map(fromWire));
    if (k === "$map" && Array.isArray((t as { $map: unknown }).$map)) return new Map((t as { $map: [unknown, unknown][] }).$map.map(([a, b]) => [fromWire(a), fromWire(b)]));
    if (k === "$error" && o["$error"] && typeof o["$error"] === "object") return new WireError(fromWire(o["$error"]) as Record<string, unknown>);
  }
  const out: Record<string, unknown> = {};
  for (const k of keys) out[k] = fromWire(o[k]);
  return out;
}

export const encodeWire = (value: unknown): string => JSON.stringify(toWire(value, new WeakSet()));
export const decodeWire = <T = unknown>(text: string): T => fromWire(JSON.parse(text)) as T;
/** Content type of wire-encoded bodies. */
export const WIRE_CONTENT_TYPE = "application/vnd.mrtrady.wire+json";
