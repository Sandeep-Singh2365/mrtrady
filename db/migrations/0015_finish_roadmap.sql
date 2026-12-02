ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS environment text NOT NULL DEFAULT 'sandbox';
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean NOT NULL DEFAULT false;

-- Saved list filters (per user, per business)
CREATE TABLE public.saved_filters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  list text NOT NULL,
  name text NOT NULL,
  params jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_filters TO authenticated;
GRANT ALL ON public.saved_filters TO service_role;
ALTER TABLE public.saved_filters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant isolation" ON public.saved_filters AS RESTRICTIVE FOR ALL TO authenticated
  USING (org_id = public.current_org_id()) WITH CHECK (org_id = public.current_org_id());
CREATE POLICY "Own filters" ON public.saved_filters FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Printable form templates and filled forms
CREATE TABLE public.form_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'custom',
  layout jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.form_templates TO authenticated;
GRANT ALL ON public.form_templates TO service_role;
ALTER TABLE public.form_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant isolation" ON public.form_templates AS RESTRICTIVE FOR ALL TO authenticated
  USING (org_id = public.current_org_id()) WITH CHECK (org_id = public.current_org_id() AND public.org_writable(org_id));
CREATE POLICY "Members read templates" ON public.form_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "Office full access" ON public.form_templates FOR ALL TO authenticated
  USING (public.is_office(auth.uid())) WITH CHECK (public.is_office(auth.uid()));

CREATE TABLE public.form_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  template_id uuid REFERENCES public.form_templates(id) ON DELETE SET NULL,
  job_id uuid REFERENCES public.jobs(id) ON DELETE CASCADE,
  title text NOT NULL,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  pdf_path text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.form_submissions TO authenticated;
GRANT ALL ON public.form_submissions TO service_role;
ALTER TABLE public.form_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant isolation" ON public.form_submissions AS RESTRICTIVE FOR ALL TO authenticated
  USING (org_id = public.current_org_id()) WITH CHECK (org_id = public.current_org_id() AND public.org_writable(org_id));
CREATE POLICY "Office full access" ON public.form_submissions FOR ALL TO authenticated
  USING (public.is_office(auth.uid())) WITH CHECK (public.is_office(auth.uid()));
CREATE POLICY "Staff own job forms" ON public.form_submissions FOR ALL TO authenticated
  USING (job_id IS NOT NULL AND public.is_assigned(job_id, auth.uid()))
  WITH CHECK (job_id IS NOT NULL AND public.is_assigned(job_id, auth.uid()));

-- Storage: files belong to a business folder (or legacy job/client folder of that business)
CREATE OR REPLACE FUNCTION public.storage_path_allowed(_name text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE f text[] := string_to_array(_name, '/'); o uuid := public.current_org_id(); k text;
BEGIN
  IF o IS NULL OR f IS NULL THEN RETURN false; END IF;
  IF f[1] = o::text THEN RETURN true; END IF;
  k := CASE WHEN f[1] = 'attachments' THEN f[2] ELSE f[1] END;
  IF k !~ '^[0-9a-f-]{36}$' THEN RETURN false; END IF;
  RETURN EXISTS (SELECT 1 FROM public.jobs WHERE id = k::uuid AND org_id = o)
      OR EXISTS (SELECT 1 FROM public.clients WHERE id = k::uuid AND org_id = o);
END $$;
REVOKE EXECUTE ON FUNCTION public.storage_path_allowed(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.storage_path_allowed(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "job files read" ON storage.objects;
DROP POLICY IF EXISTS "job files upload" ON storage.objects;
CREATE POLICY "job files read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'job-files' AND public.storage_path_allowed(name));
CREATE POLICY "job files upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'job-files' AND public.storage_path_allowed(name));
CREATE POLICY "job files update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'job-files' AND public.storage_path_allowed(name));

-- Lock down older security-definer functions
REVOKE EXECUTE ON FUNCTION public.apply_stock_movement() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.invoice_line_stock() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.on_feedback_created() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.on_payment_created() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.on_quote_responded() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.on_request_created() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.generate_service_plan_jobs() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.queue_followups() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_office(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_assigned(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_office(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_assigned(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.generate_service_plan_jobs() TO service_role;
GRANT EXECUTE ON FUNCTION public.queue_followups() TO service_role;