import { useEffect, useState } from "react";
import { useDraft } from "@/lib/useDraft";
import { Modal } from "@/components/Modal";
import { ClientPicker } from "@/components/ClientPicker";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

/** "New quote" / "New invoice": pick (or quick-add) a client, then create. */
export function NewDocDialog({ open, onClose, kind, initialClient, onCreate }: {
  open: boolean; onClose: () => void; kind: "quote" | "invoice"; initialClient?: string; onCreate: (clientId: string) => Promise<void>;
}) {
  // The chosen client is kept as a draft if the dialog is closed before creating.
  const d = useDraft(`new-${kind}`, { client: "" }, { label: kind === "quote" ? "New quote" : "New invoice", path: kind === "quote" ? "/quotes?new=true" : "/invoices?new=true" });
  const client = d.value.client;
  const setClient = (id: string) => d.setValue({ client: id });
  useEffect(() => { if (initialClient) d.setValue({ client: initialClient }); }, [initialClient]); // eslint-disable-line react-hooks/exhaustive-deps
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title={kind === "quote" ? "New quote" : "New invoice"}>
      <div className="space-y-3">
        <div className="space-y-1">
          <Label>Client</Label>
          <ClientPicker value={client} onChange={(id) => setClient(id)} />
        </div>
        <Button className="w-full" disabled={!client || busy} onClick={async () => { setBusy(true); try { await onCreate(client); d.clear(); } finally { setBusy(false); } }}>
          {busy ? "Creating…" : kind === "quote" ? "Create quote" : "Create invoice"}
        </Button>
      </div>
    </Modal>
  );
}
