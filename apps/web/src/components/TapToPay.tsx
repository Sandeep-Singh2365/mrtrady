import { useState } from "react";
import { useServerFn } from "@/compat/server-fn";
import QRCode from "qrcode";
import { Nfc, QrCode, Copy } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { checkTerminal, invoicePayLink, startTapToPay } from "@/lib/connections.functions";
import { collectOnPhone, tapToPayPlugin } from "@/lib/tapToPay";

const money = (n: number) => `$${n.toFixed(2)}`;

/** Take a contactless payment on site: on the phone app the phone itself is the card reader;
 *  in the browser the customer scans a QR code and taps/pays on their own phone. */
export function TapToPay({ invoiceId, balance, onPaid }: { invoiceId: string; balance: number; onPaid: () => void }) {
  const start = useServerFn(startTapToPay);
  const link = useServerFn(invoicePayLink);
  const check = useServerFn(checkTerminal);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState<{ url: string; img: string } | null>(null);
  if (balance <= 0) return null;
  const native = tapToPayPlugin();

  async function tap() {
    setBusy(true);
    try {
      const s = await start({ data: { invoiceId, amount: balance } });
      toast(`Hold the customer's card or phone near the top of your phone — ${money(balance)}`);
      await collectOnPhone(native!, s);
      for (let i = 0; i < 20; i++) {
        const { status } = await check({ data: { id: s.id } });
        if (status === "completed") { toast.success("Payment received"); onPaid(); return; }
        if (status !== "pending") { toast.error(`Payment ${status}`); return; }
        await new Promise((r) => setTimeout(r, 1500));
      }
      toast.error("Payment is still processing — check the invoice in a minute");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  async function showQr() {
    setBusy(true);
    try {
      const r = await link({ data: { invoiceId, amount: balance } });
      if (!r.url) { toast.error(r.error ?? "Couldn't create the payment link"); return; }
      setQr({ url: r.url, img: await QRCode.toDataURL(r.url, { width: 260, margin: 1 }) });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <>
      {native
        ? <Button variant="outline" disabled={busy} onClick={tap}><Nfc className="mr-1 h-4 w-4" />{busy ? "Waiting for tap…" : `Tap to Pay ${money(balance)}`}</Button>
        : <Button variant="outline" disabled={busy} onClick={showQr}><QrCode className="mr-1 h-4 w-4" />{busy ? "Preparing…" : "Customer pays on their phone"}</Button>}
      <Dialog open={!!qr} onOpenChange={(o) => { if (!o) { setQr(null); onPaid(); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Scan to pay {money(balance)}</DialogTitle></DialogHeader>
          {qr && <div className="space-y-3 text-center">
            <img src={qr.img} alt="Payment QR code" className="mx-auto h-64 w-64 rounded-md border bg-white p-2" />
            <p className="text-sm text-muted-foreground">The customer scans this with their phone camera and pays by card, Apple Pay or Google Pay. The invoice updates once paid.</p>
            <Button variant="outline" size="sm" onClick={() => { void navigator.clipboard.writeText(qr.url); toast.success("Link copied"); }}><Copy className="mr-1 h-4 w-4" />Copy link</Button>
          </div>}
        </DialogContent>
      </Dialog>
    </>
  );
}
