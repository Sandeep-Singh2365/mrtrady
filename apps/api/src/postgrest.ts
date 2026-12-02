import { spawn, type ChildProcess } from "node:child_process";
import { config } from "./config";

/**
 * In the Docker image the API starts PostgREST itself (POSTGREST_EMBEDDED=true), so one container = one service.
 * PostgREST is only reachable on 127.0.0.1; the outside world goes through the NestJS gateway.
 */
export function startEmbeddedPostgrest(): ChildProcess | null {
  if (process.env["POSTGREST_EMBEDDED"] !== "true") return null;
  // Direct (non-pooled) URL preferred: PostgREST keeps its own pool and listens for schema reloads.
  const dbUri = process.env["POSTGREST_DB_URL"] ?? authenticatorUrl(process.env["DATABASE_URL_DIRECT"] ?? config.databaseUrl);
  const port = new URL(config.postgrestUrl).port || "3001";
  let child: ChildProcess | null = null;
  const start = () => {
    child = spawn(process.env["POSTGREST_BIN"] ?? "postgrest", [], {
      stdio: ["ignore", "inherit", "inherit"],
      env: {
        ...process.env,
        PGRST_DB_URI: dbUri,
        PGRST_DB_SCHEMAS: "public",
        PGRST_DB_ANON_ROLE: "anon",
        PGRST_JWT_SECRET: config.jwtSecret,
        PGRST_SERVER_HOST: "127.0.0.1",
        PGRST_SERVER_PORT: port,
        PGRST_DB_POOL: process.env["PGRST_DB_POOL"] ?? "10",
        PGRST_DB_POOL_MAX_IDLETIME: process.env["PGRST_DB_POOL_MAX_IDLETIME"] ?? "30",   // lets Neon scale to zero when idle
        PGRST_DB_PREPARED_STATEMENTS: /-pooler\./.test(dbUri) ? "false" : "true",      // Neon pooled URLs need this off
        PGRST_DB_MAX_ROWS: process.env["PGRST_DB_MAX_ROWS"] ?? "5000",
        PGRST_LOG_LEVEL: process.env["PGRST_LOG_LEVEL"] ?? "error",
      },
    });
    child.on("exit", (code) => {
      console.error(`[postgrest] exited with ${code}; restarting in 2s`);
      setTimeout(start, 2000);
    });
  };
  start();
  const stop = () => child?.kill("SIGTERM");
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  return child;
}

/** postgres://owner:pw@host/db  ->  postgres://authenticator:<AUTHENTICATOR_PASSWORD>@host/db */
export function authenticatorUrl(ownerUrl: string) {
  const u = new URL(ownerUrl);
  u.username = "authenticator";
  u.password = process.env["AUTHENTICATOR_PASSWORD"] ?? "";
  return u.toString();
}
