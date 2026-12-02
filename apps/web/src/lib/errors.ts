/**
 * Translates backend/database errors into plain, actionable messages so people never
 * see internal names (policies, constraints, codes). Also classifies errors that need
 * a UI response (read-only business → plan box, plan-locked feature → upgrade prompt).
 */
export type ErrorKind = "readonly" | "plan" | "duplicate" | "invalid" | "notFound" | "permission" | "network" | "auth" | "other";
export type Friendly = { kind: ErrorKind; message: string };

type ErrLike = { message?: unknown; code?: unknown; details?: unknown } | string | null | undefined;

export function friendlyError(err: unknown): Friendly {
  const e = err as ErrLike;
  const raw = typeof e === "string" ? e : String((e && (e as { message?: unknown }).message) ?? "");
  const code = typeof e === "object" && e ? String((e as { code?: unknown }).code ?? "") : "";
  const m = raw.toLowerCase();
  if (m.includes("tenant isolation") || m.includes("read-only") || m.includes("org_writable"))
    return { kind: "readonly", message: "This business is read-only — the trial ended or a payment is overdue. Choose a plan to keep working." };
  if (m.includes("plan feature") || m.includes("not on your plan") || m.includes("has_feature") || m.includes("seat limit") || m.includes("business limit"))
    return { kind: "plan", message: "That isn't included in your current plan. Upgrade to use it." };
  if (code === "23505" || m.includes("duplicate key"))
    return { kind: "duplicate", message: "That already exists — try a different name or number." };
  if (code === "23503" || m.includes("foreign key"))
    return { kind: "invalid", message: "This is still linked to other records, or a linked record no longer exists." };
  if (code === "23514" || m.includes("check constraint"))
    return { kind: "invalid", message: "Some values aren't allowed — check amounts aren't negative and required details are filled in." };
  if (code === "23502" || m.includes("null value in column"))
    return { kind: "invalid", message: "A required detail is missing." };
  if (code === "22P02" || m.includes("invalid input syntax"))
    return { kind: "invalid", message: "One of the values isn't in the right format." };
  if (code === "PGRST116" || m.includes("0 rows") || m.includes("not found"))
    return { kind: "notFound", message: "We couldn't find that record — it may have been deleted." };
  if (code === "42501" || m.includes("row-level security") || m.includes("permission denied") || m.includes("not allowed"))
    return { kind: "permission", message: "You don't have permission to do that. Ask the business owner." };
  if (m.includes("failed to fetch") || m.includes("network"))
    return { kind: "network", message: "Can't reach the server — check your connection and try again." };
  if (m.includes("jwt") || m.includes("invalid login") || m.includes("not authenticated"))
    return { kind: "auth", message: m.includes("invalid login") ? "Email or password is incorrect." : "Your session expired — please sign in again." };
  // Messages we wrote ourselves are already plain; strip technical prefixes otherwise.
  const looksTechnical = /pgrst|sqlstate|relation "|column "|function |syntax error|violates/i.test(raw);
  return { kind: "other", message: !raw || looksTechnical ? "Something went wrong. Please try again." : raw };
}

export const READONLY_EVENT = "mrtrady:readonly";
export const PLAN_EVENT = "mrtrady:plan";
