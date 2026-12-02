import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const integ = () => import("./integrations.server");

export const getChannelStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => (await integ()).channelStatus());

/** Send everything waiting in the outbox (queued, or failed fewer than 3 times). */
export const sendOutbox = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed } = await context.supabase.rpc("has_permission", { _perm: "send_messages" });
    if (!allowed) throw new Error("Forbidden");
    const { channelStatus } = await integ();
    const { channelFor } = await import("./providers.server");
    const st = channelStatus();
    // claim_outbox locks rows (SKIP LOCKED), so two people pressing "Send" never send the same message twice.
    const { data: rows, error } = await context.supabase.rpc("claim_outbox", { _limit: 50 });
    if (error) throw new Error(error.message);
    let sent = 0, failed = 0, waiting = 0;
    for (const m of rows ?? []) {
      const ch = channelFor(m.channel);
      if (!ch || (m.channel === "email" && !st.email) || (m.channel === "sms" && !st.sms) || !m.to_addr) {
        waiting++; await context.supabase.from("message_log").update({ claimed_at: null }).eq("id", m.id); continue;
      }
      const r = await ch.send(m.to_addr, m.subject ?? "Message", m.body);
      if (r.ok) { sent++; await context.supabase.from("message_log").update({ status: "sent", sent_at: new Date().toISOString(), error: null, attempts: m.attempts + 1, claimed_at: null }).eq("id", m.id); }
      else { failed++; await context.supabase.from("message_log").update({ status: "failed", error: r.reason, attempts: m.attempts + 1, claimed_at: null }).eq("id", m.id); }
    }
    return { sent, failed, waiting };
  });

/** "On my way": stamps the job, queues a text (or email) with the live tracking link, and sends it if possible. */
export const sendOnMyWay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { jobId: string; eta: number }) => z.object({ jobId: z.string().uuid(), eta: z.number().int().min(1).max(600) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const { data: job } = await db.from("jobs").select("id,job_no,track_token,client_id,clients(name,phone,email)").eq("id", data.jobId).maybeSingle();
    if (!job) throw new Error("Job not found");
    // Job was readable through row-level access, so the caller may act on it; write with admin rights.
    const db2 = (await import("@/integrations/supabase/client.server")).supabaseAdmin;
    await db2.from("jobs").update({ on_my_way_at: new Date().toISOString(), eta_minutes: data.eta }).eq("id", job.id);
    const { data: me } = await db.from("profiles").select("full_name").eq("id", context.userId).single();
    const { data: biz } = await db.from("business_settings").select("name").limit(1).maybeSingle();
    const link = `${new URL(getRequest().url).origin}/track/${job.track_token}`;
    const body = `Hi ${job.clients?.name ?? ""}, ${me?.full_name ?? "your technician"} from ${biz?.name ?? "us"} is on the way, about ${data.eta} min. Track: ${link}`;
    const phone = job.clients?.phone, email = job.clients?.email;
    await db2.from("activity_log").insert({ job_id: job.id, user_id: context.userId, message: `On my way — ETA ${data.eta} min` });
    if (!phone && !email) return { link, delivered: false, reason: "Client has no phone or email" };
    const channel = phone ? "sms" : "email";
    const { data: row } = await db2.from("message_log").insert({ channel, template_key: "on_my_way", to_addr: phone ?? email ?? null, subject: "On my way", body, status: "queued", job_id: job.id, client_id: job.client_id }).select("id").single();
    const { sendSms, sendEmail } = await integ();
    const r = phone ? await sendSms(phone, body) : await sendEmail(email!, "On my way", body);
    if (row) await db2.from("message_log").update(r.ok ? { status: "sent", sent_at: new Date().toISOString(), attempts: 1 } : { status: r.reason === "not_configured" ? "queued" : "failed", error: r.ok ? null : r.reason }).eq("id", row.id);
    return { link, delivered: r.ok, reason: r.ok ? null : r.reason };
  });
