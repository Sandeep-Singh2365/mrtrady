import { CronExpressionParser } from "cron-parser";
import { pool, sql } from "../common/db";
import { config } from "../config";
import { matchRoute } from "../webhooks/webhooks.controller";
import { als } from "../common/request-context";

/**
 * Scheduled work (replaces pg_cron + Lovable's scheduler):
 *  1. SQL jobs stored by cron.schedule(...) in the migrations (cron.job table), each on its UTC schedule.
 *  2. The dispatcher (/api/public/cron/dispatch: push alerts, email/SMS outbox, accounting sync), at most every 2 minutes.
 * runTick() is safe to call from anywhere, any number of times: a Postgres advisory lock lets one caller
 * through at a time and each job remembers when it last ran.
 * Triggers: in-process timer (long-running server), GET/POST /api/public/cron/tick (Vercel Cron or any pinger),
 * and optionally piggy-backed on normal requests (TICK_ON_REQUEST=true, useful on serverless staging).
 */
const LOCK = 727_001;
const DISPATCH_EVERY_MS = 2 * 60_000;

async function runSqlJobs(now: Date) {
  const jobs = (await sql(`select jobid, jobname, schedule, command, last_run_at from cron.job where active`)).rows;
  let ran = 0;
  for (const j of jobs) {
    let due = false;
    try {
      const prev = CronExpressionParser.parse(j.schedule, { currentDate: now, tz: "UTC" }).prev().toDate();
      due = !j.last_run_at || new Date(j.last_run_at) < prev;
    } catch { continue; }
    if (!due) continue;
    ran++;
    try {
      await sql(j.command);
      await sql(`update cron.job set last_run_at=now(), last_status='succeeded', last_error=null where jobid=$1`, [j.jobid]);
    } catch (e: any) {
      await sql(`update cron.job set last_run_at=now(), last_status='failed', last_error=$2 where jobid=$1`, [j.jobid, String(e.message).slice(0, 500)]);
      console.error(`[cron] ${j.jobname} failed:`, e.message);
    }
  }
  return ran;
}

async function runDispatcher() {
  const last = (await sql(`select value from meta.state where key='dispatch_last_run'`).catch(() => ({ rows: [] as any[] }))).rows[0]?.value;
  if (last && Date.now() - Number(last) < DISPATCH_EVERY_MS - 5_000) return false;
  await sql(`insert into meta.state(key,value) values ('dispatch_last_run',$1) on conflict (key) do update set value=excluded.value, updated_at=now()`, [String(Date.now())]);
  const secret = process.env["CRON_SECRET"];
  const hit = matchRoute("/api/public/cron/dispatch");
  if (!secret || !hit?.route.handlers.POST) return false;
  const request = new Request(`${config.publicAppUrl}/api/public/cron/dispatch`, { method: "POST", headers: { authorization: `Bearer ${secret}` } });
  const r = await als.run({ request, token: null, claims: null }, () => hit.route.handlers.POST!({ request, params: {} }));
  if (r.status >= 400) console.error(`[cron] dispatch -> ${r.status} ${await r.text()}`);
  return true;
}

export async function runTick(): Promise<{ ran: boolean; sqlJobs?: number; dispatched?: boolean }> {
  const c = await pool.connect();
  try {
    const got = (await c.query("select pg_try_advisory_lock($1) as ok", [LOCK])).rows[0].ok;
    if (!got) return { ran: false };
    try {
      const sqlJobs = await runSqlJobs(new Date());
      const dispatched = await runDispatcher();
      return { ran: true, sqlJobs, dispatched };
    } finally {
      await c.query("select pg_advisory_unlock($1)", [LOCK]);
    }
  } finally {
    c.release();
  }
}

let lastRequestTick = 0;
/** Called on incoming requests when TICK_ON_REQUEST=true: at most one background tick per minute per instance. */
export function maybeTickInBackground() {
  if (!config.tickOnRequest || Date.now() - lastRequestTick < 60_000) return;
  lastRequestTick = Date.now();
  void runTick().catch((e) => console.error("[cron] background tick failed", e));
}

export function startScheduler() {
  if (!config.schedulerEnabled) return;
  const tick = () => void runTick().catch((e) => console.error("[cron] tick failed", e));
  const ms = 60_000 - (Date.now() % 60_000) + 2_000;   // align to the minute
  setTimeout(() => { tick(); setInterval(tick, 60_000); }, ms);
  console.log("[cron] scheduler started");
}
