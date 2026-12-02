// Replaces the Supabase service-role client. Bypasses RLS — server-side code only.
import { adminClient } from "../../common/db-client";

export const supabaseAdmin = adminClient;
