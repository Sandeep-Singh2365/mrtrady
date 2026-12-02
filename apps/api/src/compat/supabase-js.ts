// Type-only stand-in for "@supabase/supabase-js". The original code used SupabaseClient without a Database
// type parameter (untyped), so keep it untyped here too.
export type SupabaseClient<_DB = any, _S = any, _T = any> = any;
