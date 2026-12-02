// Stand-in for "@tanstack/react-router" used only by the original API route files (src/app/routes/api/**).
// createFileRoute(path)({ server: { handlers: { POST: ({ request, params }) => Response } } }) is registered
// and served by RoutesController with a standard Web Request/Response.
export type Handler = (a: { request: Request; params: Record<string, string> }) => Response | Promise<Response>;
export type ServerRoute = { path: string; handlers: Partial<Record<"GET" | "POST" | "PUT" | "PATCH" | "DELETE", Handler>> };

export function createFileRoute(path: string) {
  return (opts: { server?: { handlers?: ServerRoute["handlers"] } }): { __mt_route: ServerRoute } => ({
    __mt_route: { path, handlers: opts.server?.handlers ?? {} },
  });
}
