import { resolvePaddlePrice } from "@/lib/billing.functions";

const clientToken = process.env["NEXT_PUBLIC_PAYMENTS_CLIENT_TOKEN"] || undefined;

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Paddle: any;
  }
}

export function getPaddleEnvironment(): "sandbox" | "live" {
  return clientToken?.startsWith("test_") ? "sandbox" : "live";
}

let ready: Promise<void> | null = null;
export function initializePaddle() {
  if (ready) return ready;
  if (!clientToken) return Promise.reject(new Error("Payments are not set up"));
  ready = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    s.onload = () => {
      window.Paddle.Environment.set(getPaddleEnvironment() === "sandbox" ? "sandbox" : "production");
      window.Paddle.Initialize({ token: clientToken });
      resolve();
    };
    s.onerror = () => { ready = null; reject(new Error("Checkout could not load")); };
    document.head.appendChild(s);
  });
  return ready;
}

export async function openSubscriptionCheckout(o: { planId: string; interval: "month" | "year"; extraSeats: number; email?: string | null; orgId: string; userId: string; extraOrgIds?: string[] }) {
  await initializePaddle();
  const env = getPaddleEnvironment();
  const suffix = o.interval === "year" ? "yearly" : "monthly";
  const others = [...new Set(o.extraOrgIds ?? [])].filter((id) => id !== o.orgId);
  // One plan item per business covered; the webhook re-verifies the payer owns/admins each business.
  const items = [{ priceId: await resolvePaddlePrice({ data: { priceId: `${o.planId}_${suffix}`, environment: env } }), quantity: 1 + others.length }];
  if (o.extraSeats > 0) items.push({ priceId: await resolvePaddlePrice({ data: { priceId: `extra_user_${suffix}`, environment: env } }), quantity: o.extraSeats });
  window.Paddle.Checkout.open({
    items,
    customer: o.email ? { email: o.email } : undefined,
    customData: { orgId: o.orgId, orgIds: others, userId: o.userId },
    settings: { displayMode: "overlay", successUrl: `${window.location.origin}/billing?checkout=success`, allowLogout: false, variant: "one-page" },
  });
}
