import "reflect-metadata";
import { Controller, Get, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import cookieParser from "cookie-parser";
import express from "express";
import { config } from "./config";
import { pool } from "./common/db";
import { postgrestFetch } from "./common/postgrest-fetch";
import { AuthController } from "./auth/auth.controller";
import { StorageController } from "./storage/storage.controller";
import { WebhooksController } from "./webhooks/webhooks.controller";
import { RpcController, rpcIds } from "./rpc/rpc.controller";
import { maybeTickInBackground, startScheduler } from "./scheduler/scheduler";
import { CronController } from "./scheduler/cron.controller";
import { startEmbeddedPostgrest } from "./postgrest";

@Controller("api")
class HealthController {
  @Get("health")
  async health() {
    const db = await pool.query("select 1 as ok").then(() => "ok", (e) => `error: ${e.message}`);
    const rest = await postgrestFetch(config.postgrestUrl + "/").then((r) => (r.ok ? "ok" : `status ${r.status}`), (e) => `error: ${e.message}`);
    return { status: db === "ok" && rest === "ok" ? "ok" : "degraded", db, postgrest: rest, operations: rpcIds().length, time: new Date().toISOString() };
  }
}

@Module({ controllers: [HealthController, CronController, AuthController, RpcController, StorageController, WebhooksController] })
class AppModule {}

async function bootstrap() {
  startEmbeddedPostgrest();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false, logger: ["error", "warn", "log"] });
  app.set("trust proxy", true);
  app.use(cookieParser());
  // Security headers for API responses (the web app sets its own in next.config.ts). Sign-in and data responses are
  // per-user, so no browser or proxy may store them.
  app.disable("x-powered-by");
  app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (req.path.startsWith("/api/auth") || req.path.startsWith("/api/rpc")) res.setHeader("Cache-Control", "no-store");
    next();
  });
  // Raw bodies where the original code needs exact bytes (webhook signatures, file uploads, proxied queries).
  app.use(["/api/rpc", "/api/public", "/api/storage"], express.raw({ type: () => true, limit: "30mb" }));
  app.use(express.json({ limit: "2mb" }));
  // CSRF: state-changing calls must carry a custom header (browsers can't add it cross-site without CORS approval)
  // or a Bearer token (mobile app). Public webhooks are exempt.
  app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method) || req.path.startsWith("/api/public/")) return next();
    if (req.headers["x-mt-client"] || req.headers.authorization?.startsWith("Bearer ")) return next();
    res.status(403).json({ error: "Missing x-mt-client header" });
  });
  app.use((_req: express.Request, _res: express.Response, next: express.NextFunction) => { maybeTickInBackground(); next(); });
  app.enableCors({ origin: config.corsOrigins, credentials: true });
  app.enableShutdownHooks();
  await app.listen(config.port, "0.0.0.0");
  console.log(`[api] listening on :${config.port}  (postgrest: ${config.postgrestUrl})`);
  startScheduler();
}
void bootstrap();
