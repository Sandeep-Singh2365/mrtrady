import { All, Controller, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { toWebRequest } from "../common/request-context";
import { authenticateCronRequest } from "../compat/supabase/cron-auth";
import { runTick } from "./scheduler";

/**
 * Scheduler entry point for platforms without a long-running process (Vercel Cron sends
 * "Authorization: Bearer $CRON_SECRET" automatically). Also handy for manual runs:
 *   curl -H "Authorization: Bearer <CRON_SECRET>" https://<app>/api/public/cron/tick
 */
@Controller("api/public/cron")
export class CronController {
  @All("tick")
  async tick(@Req() req: Request, @Res() res: Response) {
    const denied = await authenticateCronRequest(toWebRequest(req));
    if (denied) return res.status(denied.status).send(await denied.text());
    try {
      return res.json(await runTick());
    } catch (e: any) {
      console.error("[cron] tick failed", e);
      return res.status(500).json({ error: e.message });
    }
  }
}
