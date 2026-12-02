import { createFileRoute } from "@tanstack/react-router";

// Phone provider posts here when a call recording is ready. Signature checked before anything is saved.
export const Route = createFileRoute("/api/public/calls/recording")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { verifyTwilio } = await import("@/lib/integrations.server");
        const form = await request.formData();
        const params: Record<string, string> = {};
        form.forEach((v, k) => { params[k] = String(v); });
        const url = process.env["PUBLIC_APP_URL"] ? `${process.env["PUBLIC_APP_URL"]}/api/public/calls/recording` : request.url;
        if (!(await verifyTwilio(url, params, request.headers.get("x-twilio-signature")))) return new Response("Bad signature", { status: 403 });
        const parent = params["CallSid"] ?? "";
        const rec = params["RecordingUrl"] ?? "";
        if (!/^CA[0-9a-f]{32}$/i.test(parent) || !/^https:\/\/api\.twilio\.com\//.test(rec)) return new Response("ignored");
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        await db.from("call_logs").update({ recording_url: `${rec}.mp3`, duration_s: Number(params["RecordingDuration"] ?? 0) || null }).eq("provider_sid", parent);
        return new Response("ok");
      },
    },
  },
});
