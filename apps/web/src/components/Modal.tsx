import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export { useInDialog } from "@/lib/inDialog";

/**
 * App dialog: bottom sheet on phones (near full height, scrolls in the middle),
 * roomy centred card on desktop. Escape / phone back / tap outside closes it.
 */
export function Modal({ open, onClose, title, children, size = "md" }: { open: boolean; onClose: () => void; title: string; children: ReactNode; size?: "md" | "lg" | "xl" }) {
  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
      <DialogContent
        className={cn(
          "max-sm:top-auto max-sm:bottom-0 max-sm:max-h-[92dvh] max-sm:min-h-[55dvh] max-sm:w-full max-sm:translate-y-0 max-sm:content-start max-sm:rounded-b-none max-sm:rounded-t-2xl",
          "sm:min-h-[22rem]",
          size === "md" && "sm:max-w-xl",
          size === "lg" && "sm:max-w-2xl",
          size === "xl" && "sm:max-w-4xl",
        )}
      >
        <div aria-hidden className="mx-auto -mt-1 h-1.5 w-10 rounded-full bg-muted sm:hidden" />
        <DialogHeader><DialogTitle className="pr-8 text-left">{title}</DialogTitle></DialogHeader>
        <div className="min-w-0">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
