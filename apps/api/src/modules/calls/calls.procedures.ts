import { procedure } from "../../rpc/procedure";
import { currentRequest } from "../../common/request-context";
import { z } from "zod";

/** Two-way recorded call: phone provider rings the tech, then the client. Logged on the job diary. */
export const startCall = procedure({ access: "user", input: (d: { jobId?: string | null; clientId?: string | null; phone: string }) =>
    z.object({ jobId: z.string().uuid().nullish(), clientId: z.string().uuid().nullish(), phone: z.string().trim().min(6).max(30).regex(/^[+\d\s()-]+$/) }).parse(d) }, async ({ data, context }) => {
    const { voiceProvider } = await import("../../integrations/providers");
    const { data: me } = await context.db.from("profiles").select("phone").eq("id", context.userId).maybeSingle();
    const provider = voiceProvider();
    const log = { job_id: data.jobId ?? null, client_id: data.clientId ?? null, phone: data.phone, direction: "outbound", user_id: context.userId };
    if (!provider) {
      await context.db.from("call_logs").insert({ ...log, notes: "Call from phone (calling not connected)" });
      return { ok: false as const, reason: "not_configured" };
    }
    if (!me?.phone) return { ok: false as const, reason: "Add your mobile number in My preferences first" };
    const base = process.env["PUBLIC_APP_URL"] || new URL(currentRequest().url).origin;
    const r = await provider.bridge({ techPhone: me.phone, clientPhone: data.phone, record: true, statusUrl: `${base}/api/public/calls/recording` });
    if (!r.ok) return { ok: false as const, reason: r.reason };
    await context.db.from("call_logs").insert({ ...log, provider_sid: r.sid, notes: "Recorded call" });
    return { ok: true as const };
  });
