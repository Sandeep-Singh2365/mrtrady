import { CronExpressionParser } from "cron-parser";
import { sql } from "../common/db";
import { config } from "../config";
import { matchRoute } from "../routes/routes.controller";
import { als } from "../common/request-context";

/**
 * Replaces pg_cron + the Lovable scheduler:
 *  1. Every SQL job stored by cron.schedule(...) in the migrations (cron.job table) runs on its UTC schedule.
 *  2. The dispatcher route (/api/public/cron/dispatch: push alerts, email/SMS outbox, accounting sync) runs every 2 minutes.
 * A Postgres advisory lock makes sure only one API instance runs a given tick.
 */
const LOCK = 727_001;

async function runSqlJobs(now: Date) {
  const jobs = (await sql(`select jobid, jobname, schedule, command, last_run_at from cron.job where active`)).rows;
  for (const j of jobs) {
    let due = false;
    try {
      const prev = CronExpressionParser.parse(j.schedule, { currentDate: now, tz: "UTC" }).prev().toDate();
      due = !j.last_run_at || new Date(j.last_run_at) < prev;
    } catch { continue; }
    if (!due) continue;
    try {
      await sql(j.command);
      await sql(`update cron.job set last_run_at=now(), last_status='succeeded', last_error=null where jobid=$1`, [j.jobid]);
    } catch (e: any) {
      await sql(`update cron.job set last_run_at=now(), last_status='failed', last_error=$2 where jobid=$1`, [j.jobid, String(e.message).slice(0, 500)]);
      console.error(`[cron] ${j.jobname} failed:`, e.message);
    }
  }
}

async function runDispatcher() {
  const secret = process.env["CRON_SECRET"];
  const hit = matchRoute("/api/public/cron/dispatch");
  if (!secret || !hit?.route.handlers.POST) return;
  const request = new Request(`${config.publicAppUrl}/api/public/cron/dispatch`, { method: "POST", headers: { authorization: `Bearer ${secret}` } });
  const r = await als.run({ request, token: null, claims: null }, () => hit.route.handlers.POST!({ request, params: {} }));
  if (r.status >= 400) console.error(`[cron] dispatch -> ${r.status} ${await r.text()}`);
}

export function startScheduler() {
  if (!config.schedulerEnabled) return;
  let minute = 0;
  const tick = async () => {
    const c = await (await import("../common/db")).pool.connect();
    try {
      const got = (await c.query("select pg_try_advisory_lock($1) as ok", [LOCK])).rows[0].ok;
      if (!got) return;
      try {
        await runSqlJobs(new Date());
        if (minute++ % 2 === 0) await runDispatcher();
      } finally {
        await c.query("select pg_advisory_unlock($1)", [LOCK]);
      }
    } catch (e) {
      console.error("[cron] tick failed", e);
    } finally {
      c.release();
    }
  };
  const ms = 60_000 - (Date.now() % 60_000) + 2_000;   // align to the minute
  setTimeout(() => { void tick(); setInterval(() => void tick(), 60_000); }, ms);
  console.log("[cron] scheduler started");
}
