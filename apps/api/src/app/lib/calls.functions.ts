import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Two-way recorded call: phone provider rings the tech, then the client. Logged on the job diary. */
export const startCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { jobId?: string | null; clientId?: string | null; phone: string }) =>
    z.object({ jobId: z.string().uuid().nullish(), clientId: z.string().uuid().nullish(), phone: z.string().trim().min(6).max(30).regex(/^[+\d\s()-]+$/) }).parse(d))
  .handler(async ({ data, context }) => {
    const { voiceProvider } = await import("./providers.server");
    const { data: me } = await context.supabase.from("profiles").select("phone").eq("id", context.userId).maybeSingle();
    const provider = voiceProvider();
    const log = { job_id: data.jobId ?? null, client_id: data.clientId ?? null, phone: data.phone, direction: "outbound", user_id: context.userId };
    if (!provider) {
      await context.supabase.from("call_logs").insert({ ...log, notes: "Call from phone (calling not connected)" });
      return { ok: false as const, reason: "not_configured" };
    }
    if (!me?.phone) return { ok: false as const, reason: "Add your mobile number in My preferences first" };
    const base = process.env["PUBLIC_APP_URL"] || new URL(getRequest().url).origin;
    const r = await provider.bridge({ techPhone: me.phone, clientPhone: data.phone, record: true, statusUrl: `${base}/api/public/calls/recording` });
    if (!r.ok) return { ok: false as const, reason: r.reason };
    await context.supabase.from("call_logs").insert({ ...log, provider_sid: r.sid, notes: "Recorded call" });
    return { ok: true as const };
  });
