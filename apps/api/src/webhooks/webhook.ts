// Webhooks and callbacks from outside services (Stripe, Paddle, Twilio, OAuth providers, the scheduler), served
// at their path under /api/public by WebhooksController with a standard Web Request/Response.
export type WebhookHandler = (a: { request: Request; params: Record<string, string> }) => Response | Promise<Response>;
export type Webhook = { path: string; handlers: Partial<Record<"GET" | "POST" | "PUT" | "PATCH" | "DELETE", WebhookHandler>> };

/** defineWebhook("/api/public/stripe-webhook", { POST: async ({ request }) => new Response("ok") }); `$name` = path parameter. */
export function defineWebhook(path: string, handlers: Webhook["handlers"]): Webhook {
  return { path, handlers };
}
