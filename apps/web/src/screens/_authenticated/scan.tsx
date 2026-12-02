import { scheduleRepo } from "@/lib/repos/schedule";
import { createFileRoute, Link } from "@/compat/router";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OcrPanel } from "@/components/OcrPanel";

export const Route = createFileRoute("/_authenticated/scan")({
  head: () => ({ meta: [{ title: "Scan asset — Mr Trady" }] }),
  component: Scan,
});

type Asset = { id: string; name: string; serial: string | null; barcode: string | null; make: string | null; model: string | null; service_due: string | null; client_id: string; clients: { name: string } | null };

function Scan() {
  const video = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [code, setCode] = useState("");
  const [asset, setAsset] = useState<Asset | null | undefined>(undefined);

  async function lookup(c: string) {
    setCode(c);
    const { data } = await scheduleRepo.assetByCode(c);
    setAsset((data as Asset | null) ?? null);
  }
  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null, stop = false;
    (async () => {
      const BD = (window as unknown as { BarcodeDetector?: new (o: object) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
      if (!BD) { toast.error("This browser can't scan — type the code instead"); setOn(false); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); } catch { toast.error("Camera not available"); setOn(false); return; }
      video.current!.srcObject = stream; await video.current!.play();
      const det = new BD({ formats: ["qr_code", "code_128", "ean_13", "code_39", "upc_a"] });
      while (!stop) {
        const r = await det.detect(video.current!).catch(() => []);
        if (r[0]) { await lookup(r[0].rawValue); setOn(false); break; }
        await new Promise((res) => setTimeout(res, 300));
      }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [on]);

  async function link() {
    const serial = prompt("Asset serial number to attach this code to"); if (!serial) return;
    const { error, count } = await scheduleRepo.linkAssetCode(code, serial);
    if (error || !count) toast.error("No asset with that serial"); else { toast.success("Code linked"); lookup(code); }
  }

  return (
    <>
      <PageHeader title="Scan asset" subtitle="Scan a QR code or barcode on equipment to open its history." />
      <div className="mx-auto max-w-lg space-y-4 p-6">
        {on ? <video ref={video} className="w-full rounded-lg border" playsInline muted /> : <Button className="w-full" onClick={() => setOn(true)}>Open camera</Button>}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); lookup(code); }}><Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Or type code / serial" /><Button type="submit" variant="outline">Find</Button></form>
        {asset === null && <div className="space-y-2 rounded-lg border bg-card p-4 text-sm"><p>No asset found for “{code}”.</p><Button size="sm" variant="outline" onClick={link}>Link this code to an asset</Button></div>}
        {asset && (
          <div className="space-y-2 rounded-lg border bg-card p-4">
            <h3 className="font-semibold">{asset.name}</h3>
            <p className="text-sm text-muted-foreground">{[asset.make, asset.model].filter(Boolean).join(" ")} · Serial {asset.serial ?? "—"}</p>
            <p className="text-sm">Service due: <b>{asset.service_due ?? "—"}</b></p>
            <Link to="/clients/$id" params={{ id: asset.client_id }} className="text-sm text-primary hover:underline">Open {asset.clients?.name} →</Link>
            <div className="pt-2"><img alt="QR label" className="h-32 w-32" src={`https://api.qrserver.com/v1/create-qr-code/?size=256x256&data=${encodeURIComponent(asset.barcode || asset.id)}`} /><p className="text-xs text-muted-foreground">Print this label and stick it on the equipment.</p></div>
          </div>
        )}
        <OcrPanel onSerial={(x) => lookup(x)} />
      </div>
    </>
  );
}
