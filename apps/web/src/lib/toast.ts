/** App toast: same API as sonner, but errors are translated and can open the plan box. */
import { toast as base } from "sonner";
import { friendlyError, PLAN_EVENT, READONLY_EVENT } from "@/lib/errors";

type ErrOpts = Parameters<typeof base.error>[1];

function error(err: unknown, opts?: ErrOpts) {
  const f = friendlyError(err);
  if (typeof window !== "undefined") {
    if (f.kind === "readonly") window.dispatchEvent(new Event(READONLY_EVENT));
    if (f.kind === "plan") window.dispatchEvent(new Event(PLAN_EVENT));
  }
  return base.error(f.message, opts);
}

export const toast = Object.assign((...a: Parameters<typeof base>) => base(...a), base, { error });
