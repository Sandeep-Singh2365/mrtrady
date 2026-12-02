import { accountRepo } from "@/lib/repos/account";
import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SupportAccess } from "@/components/SupportAccess";

export const Route = createFileRoute("/_authenticated/security")({
  head: () => ({ meta: [{ title: "Security — Mr Trady" }] }),
  component: Security,
});

function Security() {
  const qc = useQueryClient();
  const { data: factors = [] } = useQuery({ queryKey: [keys.mfaFactors], queryFn: async () => (await accountRepo.mfaFactors()).data?.totp ?? [] });
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const verified = factors.filter((f) => f.status === "verified");
  const refresh = () => { qc.invalidateQueries({ queryKey: [keys.mfaFactors] }); qc.invalidateQueries({ queryKey: [keys.aal] }); };

  async function start() {
    // Clear any half-finished setup first.
    for (const f of factors.filter((x) => x.status !== "verified")) await accountRepo.mfaUnenroll(f.id);
    const { data, error } = await accountRepo.mfaEnroll();
    if (error) { toast.error(error.message); return; }
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }
  async function confirm() {
    if (!enroll) return;
    const { error } = await accountRepo.mfaVerify(enroll.id, code.trim());
    if (error) { toast.error("That code didn't match — try the newest one"); return; }
    toast.success("Two-step login is on"); setEnroll(null); setCode(""); refresh();
  }

  return (
    <>
      <div className="mb-4"><SupportAccess /></div>
      <PageHeader title="Security" subtitle="Two-step login: after your password, enter a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…)." />
      <div className="mx-auto max-w-xl space-y-4 p-6">
        <div className="space-y-3 rounded-lg border bg-card p-5">
          <h3 className="font-semibold">Two-step login is {verified.length ? <span className="text-success">on</span> : <span className="text-muted-foreground">off</span>}</h3>
          {verified.map((f) => (
            <div key={f.id} className="flex items-center justify-between text-sm">
              <span>Authenticator app</span>
              <Button size="sm" variant="outline" onClick={async () => { if (!window.confirm("Turn off two-step login?")) return; const { error } = await accountRepo.mfaUnenroll(f.id); if (error) toast.error(error.message); else { toast.success("Turned off"); refresh(); } }}>Turn off</Button>
            </div>
          ))}
          {!verified.length && !enroll && <Button onClick={start}>Set up two-step login</Button>}
          {enroll && (
            <div className="space-y-3">
              <p className="text-sm">1. Scan this with your authenticator app:</p>
              <img src={enroll.qr} alt="QR code for authenticator app" className="h-44 w-44 rounded bg-white p-2" />
              <p className="text-xs text-muted-foreground">Can't scan? Enter this key: <code className="break-all">{enroll.secret}</code></p>
              <p className="text-sm">2. Type the 6-digit code it shows:</p>
              <div className="flex gap-2">
                <Input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" aria-label="6-digit code" className="w-32" />
                <Button onClick={confirm} disabled={code.trim().length !== 6}>Turn on</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
