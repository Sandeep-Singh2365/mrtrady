#!/usr/bin/env node
// Applies db/compat/*.sql (every run, idempotent) then db/migrations/*.sql (once each, in filename order).
// Usage (repo root):  npm run db:migrate            -> uses DATABASE_URL from .env / environment
//                     npm run db:status
//                     node db/migrate.mjs --url "postgres://..."  (explicit target)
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

const client = new pg.Client({ connectionString: url, ssl: /localhost|127\.0\.0\.1|@db:/.test(url) ? false : { rejectUnauthorized: false } });
await client.connect();
try {
  if (!statusOnly) {
    for (const f of sqlFiles("compat")) {
      await client.query(readFileSync(join(here, "compat", f), "utf8"));
      console.log(`compat   ${f}`);
    }
  }
  // PostgREST logs in as "authenticator"; give it a password from the environment (never stored in git).
  if (!statusOnly && process.env.AUTHENTICATOR_PASSWORD) {
    const pw = process.env.AUTHENTICATOR_PASSWORD.replace(/'/g, "''");
    await client.query(`alter role authenticator with login password '${pw}'`);
    console.log("roles    authenticator password set");
  }
  const applied = new Map(
    (await client.query("select filename, checksum from meta.schema_migrations").catch(() => ({ rows: [] }))).rows.map((r) => [r.filename, r.checksum]),
  );
  let count = 0;
  for (const f of sqlFiles("migrations")) {
    const sql = readFileSync(join(here, "migrations", f), "utf8");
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
  console.log(statusOnly ? `${count} pending` : `${count} applied, ${applied.size} already up to date`);
  // tell PostgREST to reload its schema cache (no-op if nobody listens)
  if (!statusOnly) await client.query("notify pgrst, 'reload schema'");
} finally {
  await client.end();
}
