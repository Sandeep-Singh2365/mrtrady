import { Environment, Paddle, EventName } from "@paddle/paddle-node-sdk";

const getEnv = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is not configured`);
  return value;
};

export { EventName };
export type PaddleEnv = "sandbox" | "live";

// Paddle API directly (was routed through Lovable's connector gateway).
const baseUrl = (env: PaddleEnv) => (env === "sandbox" ? "https://sandbox-api.paddle.com" : "https://api.paddle.com");

export function getConnectionApiKey(env: PaddleEnv): string {
  return env === "sandbox" ? getEnv("PADDLE_SANDBOX_API_KEY") : getEnv("PADDLE_LIVE_API_KEY");
}

export function getPaddleClient(env: PaddleEnv): Paddle {
  return new Paddle(getConnectionApiKey(env), { environment: env === "sandbox" ? Environment.sandbox : Environment.production });
}

export async function gatewayFetch(env: PaddleEnv, path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${baseUrl(env)}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getConnectionApiKey(env)}`,
      ...init?.headers,
    },
  });
}

export function getWebhookSecret(env: PaddleEnv): string {
  return env === "sandbox" ? getEnv("PAYMENTS_SANDBOX_WEBHOOK_SECRET") : getEnv("PAYMENTS_LIVE_WEBHOOK_SECRET");
}

export async function verifyWebhook(req: Request, env: PaddleEnv) {
  const signature = req.headers.get("paddle-signature");
  const body = await req.text();
  if (!signature || !body) throw new Error("Missing signature or body");
  return await getPaddleClient(env).webhooks.unmarshal(body, getWebhookSecret(env), signature);
}

/**
 * Our plan keys ("pro_monthly", "extra_user_yearly", ...) -> Paddle price ids.
 * 1) PADDLE_PRICES_SANDBOX / PADDLE_PRICES_LIVE env JSON: {"pro_monthly":"pri_123",...}
 * 2) otherwise an active Paddle price whose custom_data.external_id equals the key (set this in the Paddle dashboard).
 */
export async function resolvePriceId(env: PaddleEnv, key: string): Promise<string | null> {
  const map = process.env[env === "sandbox" ? "PADDLE_PRICES_SANDBOX" : "PADDLE_PRICES_LIVE"];
  if (map) { try { const id = (JSON.parse(map) as Record<string, string>)[key]; if (id) return id; } catch { /* fall through */ } }
  let url: string | null = "/prices?status=active&per_page=200";
  while (url) {
    const r = await gatewayFetch(env, url);
    if (!r.ok) throw new Error(`Price lookup failed [${r.status}]`);
    const j = (await r.json()) as { data?: { id: string; custom_data?: { external_id?: string } | null }[]; meta?: { pagination?: { next?: string; has_more?: boolean } } };
    const hit = j.data?.find((p) => p.custom_data?.external_id === key);
    if (hit) return hit.id;
    const next = j.meta?.pagination?.has_more ? j.meta.pagination.next : null;
    url = next ? next.replace(/^https:\/\/[^/]+/, "") : null;
  }
  return null;
}
