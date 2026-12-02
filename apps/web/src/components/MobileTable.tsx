import type { ReactNode } from "react";

export function MobileRow({ title, subtitle, meta, actions }: { title: ReactNode; subtitle?: ReactNode; meta?: ReactNode; actions?: ReactNode }) {
  return <div className="space-y-2 p-4 text-sm"><div className="font-medium">{title}</div>{subtitle && <div className="text-muted-foreground">{subtitle}</div>}{meta && <div className="text-xs text-muted-foreground">{meta}</div>}{actions && <div>{actions}</div>}</div>;
}
