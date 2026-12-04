// Outbound email, SMS and card payments. Each switches on when its environment
// variables are set; until then callers get { ok: false, reason: "not_configured" }.
const env = (k: string) => process.env[k] || "";

export function channelStatus() {
  return {
    email: !!(env("RESEND_API_KEY") && env("EMAIL_FROM")),
    sms: !!(env("TWILIO_ACCOUNT_SID") && env("TWILIO_AUTH_TOKEN") && env("TWILIO_FROM")),
    payments: !!env("STRIPE_SECRET_KEY"),
  };
}

type Result = { ok: true; id?: string } | { ok: false; reason: string };

export async function sendEmail(to: string, subject: string, text: string): Promise<Result> {
  if (!channelStatus().email) return { ok: false, reason: "not_configured" };
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("EMAIL_FROM"), to, subject, text }),
  });
  const body = await r.text();
  if (!r.ok) return { ok: false, reason: `Email failed [${r.status}]: ${body.slice(0, 300)}` };
  return { ok: true, id: JSON.parse(body).id };
}

export async function sendSms(to: string, text: string): Promise<Result> {
  if (!channelStatus().sms) return { ok: false, reason: "not_configured" };
  const sid = env("TWILIO_ACCOUNT_SID");
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${btoa(`${sid}:${env("TWILIO_AUTH_TOKEN")}`)}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, From: env("TWILIO_FROM"), Body: text }),
  });
  const body = await r.text();
  if (!r.ok) return { ok: false, reason: `SMS failed [${r.status}]: ${body.slice(0, 300)}` };
  return { ok: true, id: JSON.parse(body).sid };
}

/** Create a Stripe Checkout session (card payment page). Amount in dollars. */
export async function createCheckout(opts: { amount: number; name: string; successUrl: string; cancelUrl: string; metadata: Record<string, string>; email?: string | null; stripeAccount?: string | null }) {
  const key = env("STRIPE_SECRET_KEY");
  if (!key) return { ok: false as const, reason: "not_configured" };
  const p = new URLSearchParams({
    mode: "payment",
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": (env("STRIPE_CURRENCY") || "aud").toLowerCase(),
    "line_items[0][price_data][unit_amount]": String(Math.round(opts.amount * 100)),
    "line_items[0][price_data][product_data][name]": opts.name,
  });
  Object.entries(opts.metadata).forEach(([k, v]) => p.set(`metadata[${k}]`, v));
  if (opts.email) p.set("customer_email", opts.email);
  // Paid straight into the business's own connected Stripe account, with an optional platform fee.
  const fee = Number(env("PLATFORM_FEE_PCT") || 0);
  if (opts.stripeAccount && fee > 0) p.set("payment_intent_data[application_fee_amount]", String(Math.round(opts.amount * fee)));
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded", ...(opts.stripeAccount ? { "Stripe-Account": opts.stripeAccount } : {}) },
    body: p,
  });
  const body = await r.json();
  if (!r.ok) return { ok: false as const, reason: `Stripe [${r.status}]: ${body?.error?.message ?? "error"}` };
  return { ok: true as const, url: body.url as string };
}

/** Stripe Checkout in subscription mode for memberships. Amount in cents. */
export async function createSubscriptionCheckout(opts: { unit_amount: number; interval: "month" | "year"; name: string; successUrl: string; cancelUrl: string; metadata: Record<string, string>; email?: string | null }) {
  const key = env("STRIPE_SECRET_KEY");
  if (!key) return { ok: false as const, reason: "not_configured" };
  const p = new URLSearchParams({
    mode: "subscription",
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": (env("STRIPE_CURRENCY") || "aud").toLowerCase(),
    "line_items[0][price_data][unit_amount]": String(opts.unit_amount),
    "line_items[0][price_data][recurring][interval]": opts.interval,
    "line_items[0][price_data][product_data][name]": opts.name,
  });
  Object.entries(opts.metadata).forEach(([k, v]) => { p.set(`metadata[${k}]`, v); p.set(`subscription_data[metadata][${k}]`, v); });
  if (opts.email) p.set("customer_email", opts.email);
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: p,
  });
  const body = await r.json();
  if (!r.ok) return { ok: false as const, reason: `Stripe [${r.status}]: ${body?.error?.message ?? "error"}` };
  return { ok: true as const, url: body.url as string };
}

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** Verify a Stripe-Signature header (v1 HMAC-SHA256, 5 minute tolerance). */
export async function verifyStripe(payload: string, header: string | null) {
  const secret = env("STRIPE_WEBHOOK_SECRET");
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=") as [string, string]));
  const t = parts["t"];
  const sigs = header.split(",").filter((x) => x.startsWith("v1=")).map((x) => x.slice(3));
  if (!t || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(await crypto.subtle.sign("HMAC", k, enc.encode(`${t}.${payload}`)));
  return sigs.includes(expected);
}

/** Verify X-Twilio-Signature (HMAC-SHA1 of URL + sorted params). */
export async function verifyTwilio(url: string, params: Record<string, string>, sig: string | null) {
  const token = env("TWILIO_AUTH_TOKEN");
  if (!token || !sig) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const k = await crypto.subtle.importKey("raw", enc.encode(token), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
  return btoa(String.fromCharCode(...mac)) === sig;
}

/** SHA-256 hex of a token, so sign-in links are never stored in plain text. */
export async function sha256(text: string) {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}
export function randomToken() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
