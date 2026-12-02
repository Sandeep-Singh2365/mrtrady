import { createFileRoute } from "@tanstack/react-router";

// Twilio posts incoming text replies here. Signature checked with TWILIO_AUTH_TOKEN.
export const Route = createFileRoute("/api/public/twilio-inbound")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { verifyTwilio } = await import("@/lib/integrations.server");
        const form = await request.formData();
        const params: Record<string, string> = {};
        form.forEach((v, k) => { params[k] = String(v); });
        const url = process.env["PUBLIC_APP_URL"] ? `${process.env["PUBLIC_APP_URL"]}/api/public/twilio-inbound` : request.url;
        if (!(await verifyTwilio(url, params, request.headers.get("x-twilio-signature")))) return new Response("Bad signature", { status: 403 });
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const from = params["From"] ?? "";
        const digits = from.replace(/\D/g, "").slice(-9);
        // Indexed lookup on the last 9 digits; if two businesses share the customer, it can't be safely assigned.
        const { data: c } = digits.length === 9 ? await db.from("clients").select("id,name,org_id").eq("phone_digits", digits).limit(2) : { data: [] };
        const client = c && c.length === 1 ? c[0] : undefined;
        // Unmatched numbers can't be tied to a business, so they're dropped.
        if (!client) return new Response("<Response></Response>", { headers: { "content-type": "text/xml" } });
        await db.from("message_log").insert({ org_id: client.org_id, channel: "sms", template_key: "inbound", to_addr: from, subject: "Reply received", body: params["Body"] ?? "", status: "received", client_id: client.id });
        await db.from("notifications").insert({ org_id: client.org_id, title: `Text from ${client.name}`, body: (params["Body"] ?? "").slice(0, 160), link: "/messages" });
        return new Response("<Response></Response>", { headers: { "content-type": "text/xml" } });
      },
    },
  },
});
