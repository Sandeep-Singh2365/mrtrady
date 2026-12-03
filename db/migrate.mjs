#!/usr/bin/env node
// Database migrations.
//   1. db/compat/*.sql      — platform objects (roles, auth, storage, cron). Idempotent; re-run only when changed.
//   2. db/migrations/*.sql  — business schema, applied once each in filename order.
// Safe to run on every deploy / cold start: an advisory lock serialises concurrent runs and a fingerprint check
// makes an up-to-date database return after one query.
//
// Usage (repo root):  npm run db:migrate          (DATABASE_URL_DIRECT, else DATABASE_URL, from env or .env)
//                     npm run db:status
//                     node db/migrate.mjs --url "postgres://..."
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

function loadEnv() {
  for (const f of [".env.local", ".env"]) {
    const p = join(root, f);
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}
loadEnv();

const args = process.argv.slice(2);
const urlArg = args.includes("--url") ? args[args.indexOf("--url") + 1] : undefined;
const statusOnly = args.includes("--status");
const url = urlArg ?? process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL is not set (use the DIRECT, non-pooled Neon URL for migrations)."); process.exit(1); }

const sqlFiles = (dir) => readdirSync(join(here, dir)).filter((f) => f.endsWith(".sql")).sort();
const sha = (s) => createHash("sha256").update(s).digest("hex").slice(0, 16);
const LOCK_ID = 727_000;

const compat = sqlFiles("compat").map((f) => ({ f, sql: readFileSync(join(here, "compat", f), "utf8") }));
const migrations = sqlFiles("migrations").map((f) => ({ f, sql: readFileSync(join(here, "migrations", f), "utf8") }));
const pwFingerprint = process.env.AUTHENTICATOR_PASSWORD ? sha(process.env.AUTHENTICATOR_PASSWORD) : "none";
const fingerprint = sha([...compat, ...migrations].map((x) => x.f + sha(x.sql)).join("|") + pwFingerprint);

const client = new pg.Client({ connectionString: url, ssl: /localhost|127\.0\.0\.1|@db[:/]/.test(url) ? false : { rejectUnauthorized: false } });
await client.connect();
try {
  // Fast path: nothing changed since the last successful run.
  if (!statusOnly) {
    const cur = await client.query("select value from meta.state where key = 'fingerprint'").catch(() => ({ rows: [] }));
    if (cur.rows[0]?.value === fingerprint) { console.log("database up to date"); await client.end(); process.exit(0); }
  }

  await client.query("select pg_advisory_lock($1)", [LOCK_ID]);
  try {
    if (!statusOnly) {
      await client.query("create schema if not exists meta");
      await client.query("create table if not exists meta.state (key text primary key, value text not null, updated_at timestamptz not null default now())");
      const done = new Map((await client.query("select key, value from meta.state where key like 'compat:%'")).rows.map((r) => [r.key, r.value]));
      for (const { f, sql } of compat) {
        if (done.get(`compat:${f}`) === sha(sql)) continue;
        await client.query(sql);
        await client.query("insert into meta.state(key, value) values ($1, $2) on conflict (key) do update set value = excluded.value, updated_at = now()", [`compat:${f}`, sha(sql)]);
        console.log(`compat   ${f}`);
      }
      // PostgREST logs in as "authenticator"; its password comes from the environment (never stored in git).
      if (process.env.AUTHENTICATOR_PASSWORD) {
        const pw = process.env.AUTHENTICATOR_PASSWORD.replace(/'/g, "''");
        await client.query(`alter role authenticator with login password '${pw}'`);
      }
    }

    const applied = new Map(
      (await client.query("select filename, checksum from meta.schema_migrations").catch(() => ({ rows: [] }))).rows.map((r) => [r.filename, r.checksum]),
    );
    let count = 0;
    for (const { f, sql } of migrations) {
      if (applied.has(f)) {
        if (applied.get(f) !== sha(sql)) console.warn(`WARNING  ${f} changed after it was applied. Never edit applied migrations; add a new one.`);
        continue;
      }
      if (statusOnly) { console.log(`pending  ${f}`); count++; continue; }
      await client.query("begin");
      try {
        await client.query(sql);
        await client.query("insert into meta.schema_migrations(filename, checksum) values ($1, $2)", [f, sha(sql)]);
        await client.query("commit");
        console.log(`applied  ${f}`);
        count++;
      } catch (e) {
        await client.query("rollback");
        console.error(`FAILED   ${f}\n${e.message}`);
        process.exitCode = 1;
        break;
      }
    }
    if (!statusOnly && !process.exitCode) {
      await client.query("insert into meta.state(key, value) values ('fingerprint', $1) on conflict (key) do update set value = excluded.value, updated_at = now()", [fingerprint]);
      await client.query("notify pgrst, 'reload schema'");   // PostgREST reloads its schema cache
    }
    console.log(statusOnly ? `${count} pending` : `${count} applied, ${applied.size} already up to date`);
  } finally {
    await client.query("select pg_advisory_unlock($1)", [LOCK_ID]).catch(() => undefined);
  }
} finally {
  await client.end().catch(() => undefined);
}
