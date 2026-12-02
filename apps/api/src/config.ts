// Central place for environment variables used by the API.
const env = (k: string, fallback?: string) => process.env[k] ?? fallback;
const req = (k: string, devFallback?: string) => {
  const v = process.env[k] ?? (process.env["NODE_ENV"] !== "production" ? devFallback : undefined);
  if (!v) throw new Error(`Missing required environment variable ${k}`);
  return v;
};

export const config = {
  port: Number(env("PORT", env("API_PORT", "4000"))),
  isProd: env("NODE_ENV") === "production",
  /** Owner connection (migrations + server-side work). Neon: use the pooled URL here. */
  databaseUrl: req("DATABASE_URL", "postgres://postgres:postgres@127.0.0.1:5432/mrtrady"),
  /** PostgREST base URL (internal). */
  postgrestUrl: req("POSTGREST_URL", "http://127.0.0.1:3001"),
  /** HS256 secret shared with PostgREST (PGRST_JWT_SECRET). >= 32 chars. */
  jwtSecret: req("JWT_SECRET", "dev-only-secret-at-least-32-characters-long!!"),
  accessTtlSec: Number(env("ACCESS_TOKEN_TTL", "900")),
  refreshTtlDays: Number(env("REFRESH_TOKEN_TTL_DAYS", "30")),
  /** Public URL of the web app (used for links in emails/SMS and OAuth callbacks). */
  publicAppUrl: env("PUBLIC_APP_URL", "http://localhost:3000")!,
  /** Origins allowed to call the API directly (the web app proxies /api, so this is mostly for the mobile app). */
  corsOrigins: (env("CORS_ORIGINS", "http://localhost:3000") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  cookieDomain: env("COOKIE_DOMAIN") || undefined,
  autoConfirmEmail: env("AUTH_AUTOCONFIRM", "true") === "true",
  storage: {
    driver: env("STORAGE_DRIVER", "local") as "local" | "s3",
    localDir: env("STORAGE_LOCAL_DIR", "../../.storage-local")!,
    s3Endpoint: env("S3_ENDPOINT"),
    s3Region: env("S3_REGION", "auto")!,
    s3Bucket: env("S3_BUCKET", "mrtrady")!,
    s3AccessKeyId: env("S3_ACCESS_KEY_ID"),
    s3SecretAccessKey: env("S3_SECRET_ACCESS_KEY"),
  },
  schedulerEnabled: env("SCHEDULER_ENABLED", "true") === "true",
};
