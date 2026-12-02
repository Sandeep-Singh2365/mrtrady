import { coreRepo } from "@/lib/repos/core";
import { createFileRoute, useNavigate } from "@/compat/router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { useMe } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({ meta: [{ title: "Set up your business — Mr Trady" }] }),
  component: Onboarding,
});

const TRADES = ["Plumbing", "Electrical", "HVAC / Air conditioning", "Carpentry & building", "Cleaning", "Landscaping & gardening", "Painting", "Pest control", "Roofing", "Locksmith", "Handyman", "Other"];

function Onboarding() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: "", trade: "Plumbing", country: "AU", abn: "" });
  const [code, setCode] = useState("");

  async function done() {
    await qc.invalidateQueries();
    navigate({ to: "/dashboard", replace: true });
  }

  useEffect(() => {
    const token = localStorage.getItem("mt_invite");
    if (!token) return;
    localStorage.removeItem("mt_invite");
    coreRepo.acceptInvitation(token).then(({ error }) => {
      if (error) toast.error(error);
      else { toast.success("You've joined the business"); done(); }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await coreRepo.createOrganization(f);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Your business is ready — 14 day free trial started");
    done();
  }
  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await coreRepo.joinOrganization(code);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    done();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div>
        <h1 className="text-3xl font-bold">{me?.orgs.length ? "Add another business" : `Welcome${me?.full_name ? `, ${me.full_name.split(" ")[0]}` : ""}`}</h1>
        <p className="text-muted-foreground">Start your own business account, or join your employer's with their code.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
        <form onSubmit={create} className="space-y-3 rounded-lg border bg-card p-5">
          <h2 className="font-semibold">Start my business</h2>
          <div className="space-y-1.5"><Label htmlFor="bn">Business name</Label><Input id="bn" required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="tr">Trade</Label>
            <select id="tr" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={f.trade} onChange={(e) => setF({ ...f, trade: e.target.value })}>{TRADES.map((t) => <option key={t}>{t}</option>)}</select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="ct">Country</Label>
              <select id="ct" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })}><option value="AU">Australia (GST 10%)</option><option value="NZ">New Zealand (GST 15%)</option></select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="abn">{f.country === "NZ" ? "NZBN" : "ABN"} (optional)</Label><Input id="abn" value={f.abn} onChange={(e) => setF({ ...f, abn: e.target.value })} /></div>
          </div>
          <Button className="w-full" disabled={busy}>Create business — start free trial</Button>
          <p className="text-xs text-muted-foreground">14 days free on the Pro plan. No card needed to start.</p>
        </form>
        <form onSubmit={join} className="space-y-3 rounded-lg border bg-card p-5">
          <h2 className="font-semibold">Join my employer</h2>
          <p className="text-sm text-muted-foreground">Ask your boss for the join code on their Staff page, or open the invite link they sent.</p>
          <Input aria-label="Join code" placeholder="e.g. 7KD2PQ9X" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="font-mono tracking-widest" />
          <Button variant="outline" className="w-full" disabled={busy || code.trim().length < 4}>Join business</Button>
        </form>
      </div>
    </div>
  );
}
