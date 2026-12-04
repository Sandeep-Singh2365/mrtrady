import pg from "pg";
import { config } from "../config";

// One pool for the whole process. Connects as the database owner; RLS is applied by switching role per transaction.
export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: Number(process.env["DB_POOL_MAX"] ?? 10),
  ssl: /localhost|127\.0\.0\.1|@db[:/]/.test(config.databaseUrl) ? false : { rejectUnauthorized: false },
});

export type Role = "anon" | "authenticated" | "service_role";
export type Claims = { sub?: string; role: Role; email?: string; [k: string]: unknown };
/** Claims of a signed-out caller. */
export const anonClaims: Claims = { role: "anon" };

/**
 * Run SQL exactly as PostgREST would for this user: inside a transaction, as the given role,
 * with request.jwt.claims set — so auth.uid(), RLS policies and SECURITY DEFINER checks behave identically.
 */
export async function withClaims<T>(claims: Claims, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(`set local role ${claims.role === "service_role" ? "service_role" : claims.role === "authenticated" ? "authenticated" : "anon"}`);
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    const r = await fn(c);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

/** Owner-level query (bypasses RLS). Only for auth tables, scheduler and system work. */
export const sql = <R extends pg.QueryResultRow = any>(text: string, params?: unknown[]) => pool.query<R>(text, params as any[]);
