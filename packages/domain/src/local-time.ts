// Calendar maths in the user's timezone. The browser sends its timezone with every API call, so server code
// computing "today" / "this week" gets the same answer the user's device would.
import { TZDate } from "@date-fns/tz";

export const DEFAULT_TIME_ZONE = "Australia/Brisbane";

export function isTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz || tz.length > 64) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; }
}

/** The same instant, with getters (getDate, getDay, setHours...) and date-fns working in `timeZone`. */
export const inTimeZone = (d: Date | number, timeZone: string): Date => new TZDate(typeof d === "number" ? d : d.getTime(), timeZone);

/** The device's timezone (browser) for sending to the API. */
export const deviceTimeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIME_ZONE; } catch { return DEFAULT_TIME_ZONE; } };
