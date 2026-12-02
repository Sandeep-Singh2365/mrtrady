/* eslint-disable @typescript-eslint/no-explicit-any */
// Card terminals for each business. Each provider is an adapter behind the same interface;
// startTerminal/terminalStatus look the adapter up in the registry instead of branching on names.
import { unseal } from "./connect.server";

type DB = any;
export type TerminalProvider = "square" | "stripe" | "stripe_tap";
export type TerminalStatus = "pending" | "completed" | "canceled" | "failed";

interface TerminalAdapter {
  label: string;
  start(acct: any, cents: number, reference: string): Promise<string>;
  status(acct: any, ref: string): Promise<TerminalStatus>;
}

const square: TerminalAdapter = {
  label: "Square",
  async start(acct, cents, reference) {
    const tok = await unseal<Record<string, string>>(acct.token_enc);
    const settings = acct.settings ?? {};
    if (!settings.device_id) throw new Error("Pair a Square Terminal first (enter its device ID in Integrations)");
    const r = await fetch("https://connect.squareup.com/v2/terminals/checkouts", {
      method: "POST",
      headers: { Authorization: `Bearer ${tok?.["access_token"]}`, "Square-Version": "2024-10-17", "Content-Type": "application/json" },
      body: JSON.stringify({ idempotency_key: crypto.randomUUID(), checkout: { amount_money: { amount: cents, currency: "AUD" }, reference_id: reference, device_options: { device_id: settings.device_id } } }),
    });
    const body = await r.json();
    if (!r.ok) throw new Error(`Square [${r.status}]: ${body?.errors?.[0]?.detail ?? "error"}`);
    return body.checkout.id as string;
  },
  async status(acct, ref) {
    const tok = await unseal<Record<string, string>>(acct.token_enc);
    const r = await fetch(`https://connect.squareup.com/v2/terminals/checkouts/${ref}`, { headers: { Authorization: `Bearer ${tok?.["access_token"]}`, "Square-Version": "2024-10-17" } });
    const s = (await r.json())?.checkout?.status as string;
    return s === "COMPLETED" ? "completed" : s === "CANCELED" ? "canceled" : "pending";
  },
};

const stripe: TerminalAdapter = {
  label: "Stripe",
  async start(acct, cents, reference) {
    const key = process.env["STRIPE_SECRET_KEY"];
    if (!key) throw new Error("Stripe platform key isn't set yet");
    const settings = acct.settings ?? {};
    if (!settings.reader_id) throw new Error("Register a Stripe reader first (enter its reader ID in Integrations)");
    const h = { Authorization: `Bearer ${key}`, "Stripe-Account": acct.account_ref, "Content-Type": "application/x-www-form-urlencoded" };
    const fee = Number(process.env["PLATFORM_FEE_PCT"] ?? 0);
    const pi = await fetch("https://api.stripe.com/v1/payment_intents", { method: "POST", headers: h, body: new URLSearchParams({ amount: String(cents), currency: "aud", "payment_method_types[]": "card_present", capture_method: "automatic", description: reference, ...(fee > 0 ? { application_fee_amount: String(Math.round((cents * fee) / 100)) } : {}) }) });
    const piBody = await pi.json();
    if (!pi.ok) throw new Error(`Stripe [${pi.status}]: ${piBody?.error?.message ?? "error"}`);
    const r = await fetch(`https://api.stripe.com/v1/terminal/readers/${settings.reader_id}/process_payment_intent`, { method: "POST", headers: h, body: new URLSearchParams({ payment_intent: piBody.id }) });
    const rb = await r.json();
    if (!r.ok) throw new Error(`Stripe reader [${r.status}]: ${rb?.error?.message ?? "error"}`);
    return piBody.id as string;
  },
  async status(acct, ref) {
    const r = await fetch(`https://api.stripe.com/v1/payment_intents/${ref}`, { headers: { Authorization: `Bearer ${process.env["STRIPE_SECRET_KEY"]}`, "Stripe-Account": acct.account_ref } });
    const b = await r.json();
    return b.status === "succeeded" ? "completed" : b.status === "canceled" ? "canceled" : b.last_payment_error ? "failed" : "pending";
  },
};

// Tap to Pay on iPhone / Android: the phone itself is the reader. The payment is collected by the
// native app's Stripe Terminal SDK, so "start" is done by createTapToPay below; status is Stripe's.
const stripeTap: TerminalAdapter = {
  label: "Tap to Pay",
  async start() { throw new Error("Tap to Pay starts from the phone app"); },
  status: stripe.status,
};

export const TERMINALS: Record<TerminalProvider, TerminalAdapter> = { square, stripe, stripe_tap: stripeTap };

/** Payment intent + connection token for the phone's built-in contactless reader. Amount in dollars. */
export async function createTapToPay(db: DB, orgId: string, amount: number, reference: string) {
  const key = process.env["STRIPE_SECRET_KEY"];
  if (!key) throw new Error("Card payments aren't set up yet — add your Stripe keys first");
  const acct = await account(db, orgId, "stripe");
  const h = { Authorization: `Bearer ${key}`, "Stripe-Account": acct.account_ref, "Content-Type": "application/x-www-form-urlencoded" };
  const cents = Math.round(amount * 100);
  const fee = Number(process.env["PLATFORM_FEE_PCT"] ?? 0);
  const pi = await fetch("https://api.stripe.com/v1/payment_intents", { method: "POST", headers: h, body: new URLSearchParams({ amount: String(cents), currency: "aud", "payment_method_types[]": "card_present", capture_method: "automatic", description: reference, ...(fee > 0 ? { application_fee_amount: String(Math.round((cents * fee) / 100)) } : {}) }) });
  const piBody = await pi.json();
  if (!pi.ok) throw new Error(`Stripe [${pi.status}]: ${piBody?.error?.message ?? "error"}`);
  const ct = await fetch("https://api.stripe.com/v1/terminal/connection_tokens", { method: "POST", headers: h });
  const ctBody = await ct.json();
  if (!ct.ok) throw new Error(`Stripe [${ct.status}]: ${ctBody?.error?.message ?? "error"}`);
  return { paymentIntentId: piBody.id as string, clientSecret: piBody.client_secret as string, connectionToken: ctBody.secret as string, locationId: (acct.settings?.location_id as string | undefined) ?? null };
}

function adapter(provider: string): TerminalAdapter {
  const a = TERMINALS[provider as TerminalProvider];
  if (!a) throw new Error(`Unknown card terminal provider: ${provider}`);
  return a;
}

async function account(db: DB, orgId: string, provider: TerminalProvider) {
  const { data } = await db.from("payment_accounts").select("*").eq("org_id", orgId).eq("provider", provider).maybeSingle();
  if (!data || data.status !== "connected") throw new Error(`${TERMINALS[provider]?.label ?? provider} isn't connected for this business yet`);
  return data;
}

/** Start a card payment on the business's paired terminal. Amount in dollars. */
export async function startTerminal(db: DB, orgId: string, provider: TerminalProvider, amount: number, reference: string) {
  const a = adapter(provider);
  return a.start(await account(db, orgId, provider), Math.round(amount * 100), reference);
}

/** Poll the terminal: "pending" | "completed" | "canceled" | "failed". */
export async function terminalStatus(db: DB, orgId: string, provider: TerminalProvider, ref: string) {
  const a = adapter(provider);
  return a.status(await account(db, orgId, provider), ref);
}
