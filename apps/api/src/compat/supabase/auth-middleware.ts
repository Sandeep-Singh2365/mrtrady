// Replaces the Lovable/Supabase auth middleware. Same context: { supabase, userId, claims }.
import type { Middleware } from "../react-start";
import { currentCtx } from "../../common/request-context";
import { createRestClient } from "../../data-access/rest-client";

export class UnauthorizedError extends Error { status = 401; }

export const requireSupabaseAuth: Middleware = {
  __mt_middleware: true,
  run: async () => {
    const ctx = currentCtx();
    if (!ctx?.token || !ctx.claims?.sub) throw new UnauthorizedError("Unauthorized: sign in again");
    const token = ctx.token;
    return {
      supabase: createRestClient({ token: () => token, claims: ctx.claims }),
      userId: ctx.claims.sub,
      claims: ctx.claims,
    };
  },
};
