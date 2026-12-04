// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/session.ts
import { db } from "../../data-access/request-db";

export const platformPublicRepo = {
  company: async () => await db.from("platform_settings").select("legal_name,trading_name,abn,acn,address,support_email,phone").maybeSingle(),
};
