import { Mail, MessageSquare, Phone } from "lucide-react";
import { CopyButton } from "@/components/FieldBar";

/** Call / text / email icons (stop row clicks so they work inside list links). */
export function ContactActions({ phone, email, copy }: { phone?: string | null | undefined; email?: string | null | undefined; copy?: string | null | undefined }) {
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  const cls = "inline-grid h-9 w-9 place-items-center rounded-md border text-primary hover:bg-accent";
  return (
    <span className="inline-flex gap-1" onClick={stop}>
      {phone && <a aria-label={`Call ${phone}`} className={cls} href={`tel:${phone}`} onClick={stop}><Phone className="h-4 w-4" /></a>}
      {phone && <a aria-label={`Text ${phone}`} className={cls} href={`sms:${phone}`} onClick={stop}><MessageSquare className="h-4 w-4" /></a>}
      {email && <a aria-label={`Email ${email}`} className={cls} href={`mailto:${email}`} onClick={stop}><Mail className="h-4 w-4" /></a>}
      {copy && <CopyButton text={copy} label="Copy" />}
    </span>
  );
}
