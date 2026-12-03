import { config } from "../config";

/**
 * fetch() to the internal PostgREST. On a cold start PostgREST may still be booting for a second or two,
 * and answers 503 until its schema cache is loaded, so both are retried briefly instead of failing the user's request.
 * (Only bodiless or buffered requests reach here, so a retry can resend the same init.)
 */
export async function postgrestFetch(input: string | URL | Request, init?: RequestInit, budgetMs = 8000): Promise<Response> {
  const started = Date.now();
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(input, init);
      if (r.status !== 503 || Date.now() - started > budgetMs) return r;
      await r.arrayBuffer().catch(() => undefined);
    } catch (e) {
      if (Date.now() - started > budgetMs) throw e;
    }
    await new Promise((r) => setTimeout(r, Math.min(100 * 2 ** attempt, 800)));
  }
}
export const postgrestUrl = () => config.postgrestUrl;
