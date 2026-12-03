import { config } from "../config";

/**
 * fetch() to the internal PostgREST. On a cold start PostgREST may still be booting for a second or two,
 * so connection errors are retried briefly instead of failing the user's request.
 */
export async function postgrestFetch(input: string | URL | Request, init?: RequestInit, budgetMs = 8000): Promise<Response> {
  const started = Date.now();
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(input, init);
    } catch (e) {
      if (Date.now() - started > budgetMs) throw e;
      await new Promise((r) => setTimeout(r, Math.min(100 * 2 ** attempt, 800)));
    }
  }
}
export const postgrestUrl = () => config.postgrestUrl;
