// Replaces the Supabase service-role client. Bypasses RLS — server-side code only.
import { adminDb } from "../../data-access/rest-client";

export const supabaseAdmin = adminDb;
