import { useEffect } from "react";
import { useBlocker } from "@/lib/navigation";

/** Warn before leaving a screen with unsaved changes (tab close, refresh and in-app navigation). */
export function useUnsavedGuard(dirty: boolean, message = "You have unsaved changes. Discard them?") {
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = message; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty, message]);
  useBlocker({ shouldBlockFn: () => (dirty ? !window.confirm(message) : false), enableBeforeUnload: false });
}
