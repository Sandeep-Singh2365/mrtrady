import { useMemo, useState } from "react";
import { Copy, Mail, MessageSquare, Send, Share2 } from "lucide-react";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/lib/toast";
import { sendDocument } from "@/lib/send.functions";
import { deviceLink, sendBody, sendSubject, type SendKind } from "@mrtrady/domain/sendTemplates";

export type SendTarget = {
  kind: SendKind; id?: string | undefined; path: string; number?: string | null | undefined; total?: string | null | undefined; due?: string | null | undefined;
  client?: { name?: string | null; email?: string | null; phone?: string | null } | null | undefined;
  businessName?: string | null | undefined;
};

/** One "Send" button for every customer document: Email, SMS, Copy link, Share. */
export function SendButton({ target, label = "Send", variant = "default", size, onSent }: { target: SendTarget; label?: string; variant?: "default" | "outline" | "secondary"; size?: "sm" | "default" | "lg"; onSent?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)}><Send className="h-4 w-4" />{label}</Button>
      {open && <SendDialog target={target} onClose={() => setOpen(false)} onSent={onSent} />}
    </>
  );
}

export function SendDialog({ target, onClose, onSent }: { target: SendTarget; onClose: () => void; onSent?: (() => void) | undefined }) {
  const link = typeof window !== "undefined" ? `${window.location.origin}${target.path}` : target.path;
  const ctx = { kind: target.kind, clientName: target.client?.name, businessName: target.businessName, number: target.number, total: target.total, due: target.due, link };
  const [channel, setChannel] = useState<"email" | "sms">(target.client?.email || !target.client?.phone ? "email" : "sms");
  const [to, setTo] = useState(channel === "email" ? target.client?.email ?? "" : target.client?.phone ?? "");
  const subject = useMemo(() => sendSubject(ctx), [target]); // eslint-disable-line react-hooks/exhaustive-deps
  const [body, setBody] = useState(sendBody(ctx, channel));
  const [busy, setBusy] = useState(false);

  function pick(c: "email" | "sms") {
    setChannel(c);
    setTo(c === "email" ? target.client?.email ?? "" : target.client?.phone ?? "");
    setBody(sendBody(ctx, c));
  }

  async function send() {
    if (!to.trim()) { toast.error(channel === "email" ? "Add an email address" : "Add a mobile number"); return; }
    setBusy(true);
    try {
      const r = await sendDocument({ data: { kind: target.kind, ...(target.id ? { id: target.id } : {}), channel, to: to.trim(), subject, body } });
      if (r.delivered) toast.success(channel === "email" ? "Email sent" : "Text sent");
      else if (r.reason === "not_configured") { window.location.href = deviceLink(channel, to.trim(), subject, body); toast.success("Opened on your device — press send there"); }
      else toast.error(r.reason ?? "Could not send");
      onSent?.(); onClose();
    } catch (e) { toast.error(e); } finally { setBusy(false); }
  }

  async function share() {
    if (navigator.share) { try { await navigator.share({ title: subject, text: body, url: link }); onSent?.(); } catch { /* user cancelled */ } }
    else { await navigator.clipboard.writeText(link); toast.success("Link copied"); }
  }

  return (
    <Modal open onClose={onClose} title={`Send ${subject.split("—")[1]?.trim() ?? ""}`}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Send by">
          <Button type="button" role="tab" aria-selected={channel === "email"} variant={channel === "email" ? "default" : "outline"} className="h-11" onClick={() => pick("email")}><Mail className="h-4 w-4" />Email</Button>
          <Button type="button" role="tab" aria-selected={channel === "sms"} variant={channel === "sms" ? "default" : "outline"} className="h-11" onClick={() => pick("sms")}><MessageSquare className="h-4 w-4" />Text (SMS)</Button>
        </div>
        <div className="space-y-1">
          <Label htmlFor="send-to">{channel === "email" ? "Email to" : "Mobile"}</Label>
          <Input id="send-to" type={channel === "email" ? "email" : "tel"} inputMode={channel === "email" ? "email" : "tel"} value={to} onChange={(e) => setTo(e.target.value)} placeholder={channel === "email" ? "name@example.com" : "04xx xxx xxx"} />
        </div>
        {channel === "email" && <div className="space-y-1"><Label>Subject</Label><Input value={subject} readOnly /></div>}
        <div className="space-y-1">
          <Label htmlFor="send-body">Message</Label>
          <Textarea id="send-body" rows={channel === "sms" ? 4 : 7} value={body} onChange={(e) => setBody(e.target.value)} />
          {channel === "sms" && <p className="text-xs text-muted-foreground">{body.length} characters · {Math.ceil(body.length / 160)} SMS</p>}
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <Button className="h-11 sm:col-span-1" disabled={busy} onClick={send}><Send className="h-4 w-4" />{busy ? "Sending…" : "Send"}</Button>
          <Button variant="outline" className="h-11" onClick={async () => { await navigator.clipboard.writeText(link); toast.success("Link copied"); }}><Copy className="h-4 w-4" />Copy link</Button>
          <Button variant="outline" className="h-11" onClick={share}><Share2 className="h-4 w-4" />Share</Button>
        </div>
        <Button variant="ghost" className="w-full" onClick={onClose}>Cancel</Button>
      </div>
    </Modal>
  );
}
