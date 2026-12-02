import { useState } from "react";
import { ScanText } from "lucide-react";
import { toast } from "@/lib/toast";
import { ai, extractFields } from "@/lib/ai";
import { CopyButton } from "@/components/FieldBar";

/** Read text from a photo on this device (serial plates, supplier invoices, meter readings). */
export function OcrPanel({ onSerial }: { onSerial?: (serial: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const f = text ? extractFields(text) : null;
  async function read(file: File) {
    setBusy(true); setText("");
    try { setText((await ai().ocr(file)).trim()); } catch (e) { toast.error(e); } finally { setBusy(false); }
  }
  return (
    <section className="space-y-3 rounded-lg border bg-card p-5">
      <h3 className="flex items-center gap-2 font-semibold"><ScanText className="h-5 w-5 text-primary" /> Read text from a photo</h3>
      <p className="text-sm text-muted-foreground">Snap a serial plate, meter or supplier invoice. Reading happens on this phone — nothing is sent anywhere. First use downloads the reader (about 10 MB).</p>
      <label className="inline-flex min-h-11 cursor-pointer items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
        {busy ? "Reading…" : "Take / choose photo"}
        <input type="file" accept="image/*" capture="environment" className="hidden" disabled={busy} onChange={(e) => { const x = e.target.files?.[0]; if (x) void read(x); }} />
      </label>
      {f && (
        <div className="space-y-2 text-sm">
          <div className="grid gap-1 sm:grid-cols-2">
            {f.serial && <div>Serial: <b>{f.serial}</b> {onSerial && <button className="text-primary underline" onClick={() => onSerial(f.serial!)}>Look up</button>}</div>}
            {f.total != null && <div>Total: <b>${f.total.toFixed(2)}</b></div>}
            {f.abn && <div>ABN: <b>{f.abn}</b></div>}
            {f.reading != null && <div>Reading: <b>{f.reading}</b></div>}
          </div>
          <div className="flex items-start gap-2"><pre className="max-h-48 flex-1 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">{text}</pre><CopyButton text={text} label="Copy text" /></div>
        </div>
      )}
    </section>
  );
}
