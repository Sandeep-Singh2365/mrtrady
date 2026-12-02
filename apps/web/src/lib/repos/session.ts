import { supabase } from "@/integrations/supabase/client";

export const sessionRepo = {
  mfaState: () => Promise.all([supabase.auth.mfa.getAuthenticatorAssuranceLevel(), supabase.auth.mfa.listFactors()]),
  signOut: () => supabase.auth.signOut(),
};

export const platformPublicRepo = {
  company: () => supabase.from("platform_settings").select("legal_name,trading_name,abn,acn,address,support_email,phone").maybeSingle(),
};
