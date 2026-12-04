import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { BRAND_FOOTER } from "@mrtrady/domain/sendTemplates";

const input = z.object({
  kind: z.enum(["quote", "invoice", "job", "booking", "invite", "portal", "receipt", "statement", "payment"]),
  id: z.string().uuid().optional(),
  channel: z.enum(["email", "sms"]),
  to: z.string().trim().min(3).max(200),
  subject: z.string().trim().max(200).optional(),
  body: z.string().trim().min(1).max(3000),
});

/**
 * Send any customer document by email or SMS. The caller must be able to read the document
 * (row-level access) and hold "send_messages". Logged in the outbox and the job diary.
 * Returns delivered:false + reason "not_configured" when no provider keys exist, so the
 * screen can fall back to the device's own mail / messages app.
 */
export const sendDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof input>) => {
    const v = input.parse(d);
    if (v.channel === "email" && !z.string().email().safeParse(v.to).success) throw new Error("Enter a valid email address");
    if (v.channel === "sms" && !/^[+\d][\d\s()-]{5,}$/.test(v.to)) throw new Error("Enter a valid mobile number");
    return v;
  })
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const { data: allowed } = await db.rpc("has_permission", { _perm: "send_messages" });
    if (!allowed) throw new Error("You don't have permission to send messages");
    let job_id: string | null = null, client_id: string | null = null, quote_id: string | null = null, invoice_id: string | null = null;
    if (data.id && (data.kind === "quote")) {
      const { data: q } = await db.from("quotes").select("id,job_id,client_id,status").eq("id", data.id).maybeSingle();
      if (!q) throw new Error("Quote not found");
      quote_id = q.id; job_id = q.job_id; client_id = q.client_id;
      if (q.status === "draft") await db.from("quotes").update({ status: "sent" }).eq("id", q.id);
    } else if (data.id && ["invoice", "receipt", "payment"].includes(data.kind)) {
      const { data: i } = await db.from("invoices").select("id,job_id,client_id,status").eq("id", data.id).maybeSingle();
      if (!i) throw new Error("Invoice not found");
      invoice_id = i.id; job_id = i.job_id; client_id = i.client_id;
      if (i.status === "draft" && data.kind === "invoice") await db.from("invoices").update({ status: "sent" }).eq("id", i.id);
    } else if (data.id && data.kind === "job") {
      const { data: j } = await db.from("jobs").select("id,client_id").eq("id", data.id).maybeSingle();
      if (!j) throw new Error("Job not found");
      job_id = j.id; client_id = j.client_id;
    } else if (data.id && (data.kind === "portal" || data.kind === "statement")) {
      const { data: c } = await db.from("clients").select("id").eq("id", data.id).maybeSingle();
      if (!c) throw new Error("Client not found");
      client_id = c.id;
    }
    const body = data.channel === "email" && !data.body.includes("Mr Trady") ? `${data.body}\n\n${BRAND_FOOTER}` : data.body;
    const { sendEmail, sendSms } = await import("./integrations.server");
    const r = data.channel === "email" ? await sendEmail(data.to, data.subject || "Message", body) : await sendSms(data.to, body);
    const status = r.ok ? "sent" : r.reason === "not_configured" ? "opened_on_device" : "failed";
    await db.from("message_log").insert({
      channel: data.channel, template_key: `send_${data.kind}`, to_addr: data.to, subject: data.subject ?? null, body,
      status, job_id, client_id, quote_id, invoice_id, sent_at: r.ok ? new Date().toISOString() : null, attempts: 1, error: r.ok || r.reason === "not_configured" ? null : r.reason,
    });
    if (job_id) await db.from("activity_log").insert({ job_id, user_id: context.userId, message: `${data.kind[0]!.toUpperCase()}${data.kind.slice(1)} sent by ${data.channel} to ${data.to}` });
    return { delivered: r.ok, reason: r.ok ? null : r.reason };
  });
