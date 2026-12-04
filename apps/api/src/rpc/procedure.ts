// Procedures: the API's operations, called by the browser at POST /api/rpc/<module>.<name>.
//
// Two kinds live in src/modules/<module>/:
//  - <module>.repository.ts  objects of methods that read/write the database as the caller (`db`, row-level
//                            security decides access). Called with positional arguments.
//  - <module>.procedures.ts  `procedure(...)` operations with an input validator and explicit access, for work
//                            that needs secrets, other services or elevated rights. Called with one input value.
import type { Claims } from "../common/db";
import { currentCtx } from "../common/request-context";
import { requestDb } from "../data-access/request-db";
import type { RestClient } from "../data-access/rest-client";

/** "public": anyone (rate-limited); "user": a signed-in user (two-step done when it's on). */
export type Access = "public" | "user";

export class UnauthorizedError extends Error {
  status = 401;
  constructor(message = "Unauthorized: sign in again") { super(message); }
}

/** What a "user" procedure receives besides its input. */
export type UserContext = { db: RestClient; userId: string; claims: Claims };

export const PROCEDURE = Symbol.for("mrtrady.procedure");
export type ProcedureMeta = { access: Access; input?: (raw: any) => any; handler: (a: { data: any; context: any }) => unknown };

/** A procedure is callable on the server too: `await sendInvoice({ invoiceId })` inside another procedure. */
export type Procedure<In, Out> = ((...input: undefined extends In ? [input?: In] : [input: In]) => Promise<Awaited<Out>>) & { [PROCEDURE]: ProcedureMeta };

type Ctx<A extends Access> = A extends "user" ? UserContext : Record<string, never>;

export function procedure<A extends Access, In, D, Out>(o: { access: A; input: (raw: In) => D }, handler: (a: { data: NoInfer<D>; context: Ctx<NoInfer<A>> }) => Out): Procedure<In, Out>;
export function procedure<A extends Access, Out>(o: { access: A }, handler: (a: { data: undefined; context: Ctx<NoInfer<A>> }) => Out): Procedure<undefined, Out>;
export function procedure(o: { access: Access; input?: (raw: any) => any }, handler: (a: { data: any; context: any }) => unknown) {
  const meta: ProcedureMeta = { access: o.access, ...(o.input ? { input: o.input } : {}), handler };
  const call = (async (input?: unknown) => runProcedure(meta, input)) as Procedure<unknown, unknown>;
  call[PROCEDURE] = meta;
  return call;
}

export const isProcedure = (v: unknown): v is Procedure<unknown, unknown> => typeof v === "function" && PROCEDURE in v;

/** The signed-in caller, or an UnauthorizedError. */
export function requireUser(): UserContext {
  const ctx = currentCtx();
  if (!ctx?.token || !ctx.claims?.sub) throw new UnauthorizedError();
  return { db: requestDb(), userId: ctx.claims.sub, claims: ctx.claims };
}

export async function runProcedure(meta: ProcedureMeta, input: unknown) {
  const context = meta.access === "user" ? requireUser() : {};
  const data = meta.input ? meta.input(input) : input;
  return meta.handler({ data, context });
}
