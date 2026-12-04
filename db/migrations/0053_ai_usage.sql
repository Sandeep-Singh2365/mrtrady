-- Server-side AI calls (speech-to-text, photo/email extraction): one row per call, for cost tracking and limits.
-- Written by the API as the signed-in user; office staff of the business can read their business's rows.
CREATE TABLE public.ai_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  capability text NOT NULL CHECK (capability IN ('transcribe', 'extract')),
  provider text NOT NULL,
  model text,
  ok boolean NOT NULL,
  error_code text,
  duration_ms integer NOT NULL,
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_usage_org_created ON public.ai_usage (org_id, created_at DESC);
GRANT SELECT, INSERT ON public.ai_usage TO authenticated;
GRANT ALL ON public.ai_usage TO service_role;
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant isolation" ON public.ai_usage AS RESTRICTIVE FOR ALL TO authenticated
  USING (org_id = public.current_org_id()) WITH CHECK (org_id = public.current_org_id());
CREATE POLICY "Own usage rows" ON public.ai_usage FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Office reads usage" ON public.ai_usage FOR SELECT TO authenticated USING (public.is_office(auth.uid()));
