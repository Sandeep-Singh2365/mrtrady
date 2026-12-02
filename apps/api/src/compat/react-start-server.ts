// Stand-in for "@tanstack/react-start/server": getRequest() returns the current incoming request.
import { currentCtx } from "../common/request-context";

export function getRequest(): Request {
  const ctx = currentCtx();
  if (!ctx) throw new Error("getRequest() called outside a request");
  return ctx.request;
}
export const getRequestHeader = (name: string) => getRequest().headers.get(name) ?? undefined;
