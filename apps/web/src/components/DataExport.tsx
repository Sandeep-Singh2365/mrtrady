import { useState } from "react";
import { zipSync, strToU8 } from "fflate";
import { toast } from "@/lib/toast";
import { businessExportRepo, EXPORT_TABLES } from "@/lib/repos/businessExport";
import { toCsv } from "@mrtrady/domain/accounting";
import { Button } from "@/components/ui/button";

// Every table here is scoped to the active business by the database's tenant rules.
const TABLES = EXPORT_TABLES;

/** Owner/admin download of the whole business as CSV files in one ZIP. */
export function DataExport() {
  const [busy, setBusy] = useState("");
  async function run() {
    const files: Record<string, Uint8Array> = {};
    const skipped: string[] = [];
    try {
      for (const t of TABLES) {
        setBusy(t.replaceAll("_", " "));
        try {
          const rows = await businessExportRepo.table(t);
          files[`${t}.csv`] = strToU8(toCsv(rows as Record<string, unknown>[]));
        } catch { skipped.push(t); }
      }
      const blob = new Blob([zipSync(files) as BlobPart], { type: "application/zip" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `mr-trady-export-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success(skipped.length ? `Downloaded. Skipped: ${skipped.join(", ")}` : "Business data downloaded");
    } finally { setBusy(""); }
  }
  return (
    <section className="space-y-2 rounded-lg border bg-card p-5">
      <h2 className="font-display font-semibold">Download your business data</h2>
      <p className="text-sm text-muted-foreground">Get all clients, jobs, quotes, invoices, payments and more as spreadsheet (CSV) files in one ZIP — for backups or moving software.</p>
      <Button variant="outline" disabled={!!busy} onClick={run}>{busy ? `Preparing ${busy}…` : "Download all data (ZIP)"}</Button>
    </section>
  );
}
