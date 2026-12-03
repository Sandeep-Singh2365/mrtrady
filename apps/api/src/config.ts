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
    driver: env("FILE_STORAGE_DRIVER", "local") as "local" | "s3" | "vercel-blob",
    localDir: env("STORAGE_LOCAL_DIR", "../../.storage-local")!,
    /** Keeps environments apart when they share one store, e.g. "staging/" and "live/". */
    keyPrefix: env("STORAGE_KEY_PREFIX", "")!,
    // S3_* (Cloudflare R2, AWS) or the AWS_* names Fly Tigris sets automatically
    s3Endpoint: env("S3_ENDPOINT") ?? env("AWS_ENDPOINT_URL_S3"),
    s3Region: env("S3_REGION") ?? env("AWS_REGION", "auto")!,
    s3Bucket: env("S3_BUCKET") ?? env("BUCKET_NAME", "mrtrady")!,
    s3AccessKeyId: env("S3_ACCESS_KEY_ID") ?? env("AWS_ACCESS_KEY_ID"),
    s3SecretAccessKey: env("S3_SECRET_ACCESS_KEY") ?? env("AWS_SECRET_ACCESS_KEY"),
  },
  /** "interval": in-process every minute (long-running server). "off": only via /api/public/cron/tick (serverless). */
  schedulerEnabled: env("SCHEDULER_ENABLED", "true") === "true",
  /** Serverless helper: run a scheduler tick (at most once a minute) in the background of normal requests. */
  tickOnRequest: env("TICK_ON_REQUEST", "false") === "true",
};
