import { SendButton } from "@/components/SendDocument";
import { backOfficeRepo } from "@/lib/repos/backOffice";
import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/lib/toast";
import { PageHeader } from "@/components/AppShell";
import { DataExport } from "@/components/DataExport";
import { useSettings } from "@/lib/data";
import { useMe } from "@/lib/auth";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { DocEditor } from "@/components/DocEditor";
import type { DocBusiness } from "@/lib/docLayout";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Business details — Mr Trady" }] }),
  component: SettingsPage,
});

const GROUPS = [
  { title: "Business details (shown on quotes & invoices)", fields: [
    ["name", "Trading name", "text"], ["legal_name", "Legal / registered name", "text"],
    ["abn", "ABN / NZBN", "text"], ["phone", "Phone", "tel"],
    ["email", "Email", "email"], ["website", "Website", "url"],
    ["address", "Business address", "text"],
  ] },
  { title: "How clients pay you", fields: [
    ["bank_name", "Bank", "text"], ["bank_account_name", "Account name", "text"],
    ["bsb", "BSB", "text"], ["account_no", "Account number", "text"],
    ["payid", "PayID (email, phone or ABN)", "text"], ["bpay_biller", "BPAY biller code", "text"],
    ["payment_terms_days", "Payment terms (days)", "number"],
  ] },
  { title: "Tax & numbering", fields: [
    ["tax_rate", "GST rate (%)", "number"], ["quote_prefix", "Quote number prefix", "text"],
    ["invoice_prefix", "Invoice number prefix", "text"],
  ] },
] as const;

function SettingsPage() {
  const { data: s } = useSettings();
  const { data: me } = useMe();
  const qc = useQueryClient();
  if (!s) return null;
  async function save(k: string, v: string) {
    const { error } = await backOfficeRepo.updateSettings(s!.id, { [k]: v === "" && k === "review_url" ? null : v });
    if (error) { toast.error(error.message); return; }
    toast.success("Saved");
    qc.invalidateQueries({ queryKey: [keys.settings] });
  }
  return (
    <>
      <PageHeader title="Business details" subtitle={me?.isAdmin ? "Changes save automatically." : "Only admins can change settings."} />
      <div className="mx-auto max-w-2xl space-y-4 p-6">
        {me?.isAdmin && <DataExport />}
        {GROUPS.map((g) => (
          <section key={g.title} className="grid gap-4 rounded-lg border bg-card p-5 sm:grid-cols-2">
            <h3 className="font-semibold sm:col-span-2">{g.title}</h3>
            {g.fields.map(([k, label, type]) => (
              <div key={k} className={k === "address" ? "space-y-1 sm:col-span-2" : "space-y-1"}>
                <Label htmlFor={`set-${k}`}>{label}</Label>
                <Input id={`set-${k}`} type={type} inputMode={type === "number" ? "decimal" : undefined} disabled={!me?.isAdmin} defaultValue={String((s as Record<string, unknown>)[k] ?? "")} onBlur={(e) => e.target.value !== String((s as Record<string, unknown>)[k] ?? "") && save(k, e.target.value)} />
              </div>
            ))}
            {g.title.startsWith("Business") && <label className="flex items-center justify-between text-sm sm:col-span-2">Registered for GST (prints "Tax Invoice" and "GST registered")
              <Switch disabled={!me?.isAdmin} checked={s.gst_registered} onCheckedChange={async (v) => { await backOfficeRepo.updateSettings(s!.id, { gst_registered: v }); qc.invalidateQueries({ queryKey: [keys.settings] }); }} />
            </label>}
          </section>
        ))}
        <div className="space-y-1 rounded-lg border bg-card p-5">
          <Label htmlFor="set-terms">Terms shown on quotes & invoices</Label>
          <Textarea id="set-terms" disabled={!me?.isAdmin} defaultValue={s.terms ?? ""} onBlur={(e) => save("terms", e.target.value)} />
        </div>
        <details className="rounded-lg border bg-card p-5" open>
          <summary className="cursor-pointer font-semibold">Preview: how your invoice looks</summary>
          <div className="pointer-events-none origin-top scale-[0.9]">
            <DocEditor kind="invoice" number={`${s.invoice_prefix}1001`} docNo={1001} issueDate={new Date().toISOString().slice(0, 10)} dueDate={new Date(Date.now() + (s.payment_terms_days || 14) * 86400000).toISOString().slice(0, 10)} taxRate={Number(s.tax_rate)}
              client={{ name: "Sample Client Pty Ltd", contact_name: "Alex Smith", billing_address: "1 Example St, Sydney NSW 2000", phone: "0400 000 000", email: "accounts@example.com" }}
              site={{ name: "Unit 4", address: "4/22 Harbour Rd, Manly NSW 2095" }}
              job={{ number: `${s.job_prefix ?? "#"}1042`, title: "Replace hot water system", description: "Removed old 250L unit, supplied and installed new 315L electric HWS." }}
              lines={[{ description: "Labour — licensed plumber (hr)", qty: 3, unit_price: 110 }, { description: "315L electric hot water system", qty: 1, unit_price: 1450 }]}
              business={s as DocBusiness} />
          </div>
        </details>
        <div className="space-y-3 rounded-lg border bg-card p-5">
          <h3 className="font-semibold">Automatic reminders</h3>
          {([["remind_booking", "Booking reminder the day before"], ["remind_overdue", "Overdue invoice reminders (3, 7 and 14 days)"], ["remind_quote", "Quote follow-ups (on the days below)"]] as const).map(([k, l]) => (
            <label key={k} className="flex items-center justify-between text-sm">{l}
              <Switch disabled={!me?.isAdmin} checked={!!s[k]} onCheckedChange={async (v) => { await backOfficeRepo.updateSettings(s!.id, { [k]: v }); qc.invalidateQueries({ queryKey: [keys.settings] }); }} />
            </label>
          ))}
          <div className="space-y-1">
            <Label>Quote follow-up days after sending (comma separated)</Label>
            <Input disabled={!me?.isAdmin} defaultValue={s.followup_days.join(", ")} onBlur={async (e) => { const days = e.target.value.split(",").map((x) => parseInt(x)).filter((n) => n > 0 && n < 366); await backOfficeRepo.updateSettings(s!.id, { followup_days: days }); toast.success("Saved"); qc.invalidateQueries({ queryKey: [keys.settings] }); }} />
          </div>
        </div>
        <div className="space-y-3 rounded-lg border bg-card p-5">
          <h3 className="font-semibold">Online booking, reviews & deposits</h3>
          {me?.orgSlug && <div className="flex flex-wrap items-center gap-2 rounded-md bg-muted/50 p-2 text-sm"><span className="min-w-0 flex-1 truncate">Your booking page: /book?b={me.orgSlug}</span><SendButton size="sm" variant="outline" label="Share booking link" target={{ kind: "booking", path: `/book?b=${me.orgSlug}`, client: null, businessName: me.orgName }} /></div>}
          <label className="flex items-center justify-between text-sm">Accept online booking requests (/book)
            <Switch disabled={!me?.isAdmin} checked={s.booking_enabled} onCheckedChange={async (v) => { await backOfficeRepo.updateSettings(s!.id, { booking_enabled: v }); qc.invalidateQueries({ queryKey: [keys.settings] }); }} />
          </label>
          <div className="space-y-1">
            <Label>Review link (Google, etc.) — sent automatically after 4–5 star feedback</Label>
            <Input disabled={!me?.isAdmin} placeholder="https://g.page/r/..." defaultValue={s.review_url ?? ""} onBlur={(e) => save("review_url", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Default deposit on new quotes (%)</Label>
            <Input type="number" min={0} max={100} disabled={!me?.isAdmin} defaultValue={s.default_deposit_pct} onBlur={(e) => save("default_deposit_pct", e.target.value)} />
          </div>
        </div>
        <DocDesigner s={s} admin={!!me?.isAdmin} save={save} />
        <div className="space-y-3 rounded-lg border bg-card p-5">
          <h3 className="font-semibold">Security</h3>
          <label className="flex items-center justify-between text-sm">Require two-step login for office staff and admins
            <Switch disabled={!me?.isAdmin} checked={s.require_mfa_office} onCheckedChange={async (v) => { await backOfficeRepo.updateSettings(s!.id, { require_mfa_office: v }); qc.invalidateQueries({ queryKey: [keys.settings] }); }} />
          </label>
          <p className="text-xs text-muted-foreground">Each person sets up their own code on the Security page.</p>
        </div>
      </div>
    </>
  );
}

type S = NonNullable<ReturnType<typeof useSettings>["data"]>;
const SHOW = [["abn", "Show ABN"], ["due_date", "Show due date"], ["line_qty", "Show quantity and unit price columns"], ["notes", "Show notes and terms"]] as const;

/** Resize an image file to a small PNG data URL so the logo can live with the settings. */
async function logoDataUrl(file: File) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 400 / img.width, 160 / img.height);
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

function DocDesigner({ s, admin, save }: { s: S; admin: boolean; save: (k: string, v: string) => Promise<void> }) {
  const qc = useQueryClient();
  const show = (s.doc_show ?? {}) as Record<string, boolean>;
  const upd = async (patch: Record<string, unknown>) => { await backOfficeRepo.updateSettings(s!.id, patch); qc.invalidateQueries({ queryKey: [keys.settings] }); };
  return (
    <div className="space-y-3 rounded-lg border bg-card p-5">
      <h3 className="font-semibold">Quote & invoice design</h3>
      <div className="flex items-center gap-4">
        {s.logo_url ? <img src={s.logo_url} alt="Logo" className="h-14 w-auto rounded border bg-background object-contain p-1" /> : <div className="grid h-14 w-28 place-items-center rounded border text-xs text-muted-foreground">No logo</div>}
        <div className="space-y-1">
          <Label htmlFor="logo">Logo</Label>
          <input id="logo" type="file" accept="image/*" disabled={!admin} className="text-sm" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; await upd({ logo_url: await logoDataUrl(f) }); toast.success("Logo saved"); }} />
          {s.logo_url && admin && <button className="block text-xs text-destructive" onClick={() => upd({ logo_url: null })}>Remove logo</button>}
        </div>
        <div className="ml-auto space-y-1">
          <Label htmlFor="brand">Colour</Label>
          <input id="brand" type="color" disabled={!admin} defaultValue={s.brand_color ?? "#f97316"} onBlur={(e) => save("brand_color", e.target.value)} className="block h-9 w-16 cursor-pointer rounded border" />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2"><Label>Letterhead (under your business name)</Label><Textarea rows={2} disabled={!admin} defaultValue={s.letterhead ?? ""} onBlur={(e) => save("letterhead", e.target.value)} /></div>
        <div className="space-y-1 sm:col-span-2"><Label>Other payment instructions (optional, shown if no bank details above)</Label><Textarea rows={3} disabled={!admin} defaultValue={s.payment_details ?? ""} onBlur={(e) => save("payment_details", e.target.value)} /></div>
        <div className="space-y-1 sm:col-span-2"><Label>Footer</Label><Textarea rows={2} disabled={!admin} defaultValue={s.doc_footer ?? ""} onBlur={(e) => save("doc_footer", e.target.value)} /></div>
      </div>
      <label className="flex items-center justify-between text-sm">Show "How to pay" slip on invoices
        <Switch disabled={!admin} checked={s.show_payment_slip} onCheckedChange={(v) => upd({ show_payment_slip: v })} />
      </label>
      {SHOW.map(([k, l]) => (
        <label key={k} className="flex items-center justify-between text-sm">{l}
          <Switch disabled={!admin} checked={show[k] !== false} onCheckedChange={(v) => upd({ doc_show: { ...show, [k]: v } })} />
        </label>
      ))}
    </div>
  );
}
