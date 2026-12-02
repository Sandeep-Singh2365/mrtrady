
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS custom_values jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS custom_values jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS preferred_contact text;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS marketing_opt_out boolean NOT NULL DEFAULT false;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS custom_values jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.client_assets ADD COLUMN IF NOT EXISTS custom_values jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.business_settings ADD COLUMN IF NOT EXISTS working_hours jsonb NOT NULL DEFAULT '{"start":"07:00","end":"16:00","days":[1,2,3,4,5]}'::jsonb;
ALTER TABLE public.business_settings ADD COLUMN IF NOT EXISTS dashboard_tiles text[] NOT NULL DEFAULT ARRAY['open_jobs','today','outstanding','revenue_month','quotes_pending','requests'];
ALTER TABLE public.business_settings ADD COLUMN IF NOT EXISTS menu_hidden jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.business_settings ADD COLUMN IF NOT EXISTS booking_questions jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.business_settings ADD COLUMN IF NOT EXISTS job_prefix text;
ALTER TABLE public.integration_connections ADD COLUMN IF NOT EXISTS tenant_ref text;
ALTER TABLE public.integration_connections ADD COLUMN IF NOT EXISTS tenant_name text;
ALTER TABLE public.integration_connections ADD COLUMN IF NOT EXISTS token_enc text;
ALTER TABLE public.integration_connections ADD COLUMN IF NOT EXISTS expires_at timestamptz;
ALTER TABLE public.integration_connections ADD COLUMN IF NOT EXISTS settings jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.integration_connections ADD COLUMN IF NOT EXISTS auto_sync boolean NOT NULL DEFAULT true;

-- Generic editable lists (job types, lead sources, leave types, holidays, service areas, statuses...)
CREATE TABLE public.org_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  kind text NOT NULL,
  label text NOT NULL,
  value text,
  color text,
  sort int NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX org_lists_kind ON public.org_lists(org_id, kind, sort);

CREATE TABLE public.custom_field_defs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  entity text NOT NULL,
  key text NOT NULL,
  label text NOT NULL,
  field_type text NOT NULL DEFAULT 'text',
  options text[] NOT NULL DEFAULT '{}',
  required boolean NOT NULL DEFAULT false,
  sort int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, entity, key)
);

CREATE TABLE public.role_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  role text NOT NULL,
  perm text NOT NULL,
  allowed boolean NOT NULL,
  UNIQUE (org_id, role, perm)
);

CREATE TABLE public.member_permission_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  perm text NOT NULL,
  allowed boolean NOT NULL,
  UNIQUE (org_id, user_id, perm)
);

CREATE TABLE public.doc_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  kind text NOT NULL,
  name text NOT NULL,
  body text NOT NULL DEFAULT '',
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.project_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  stage_id uuid REFERENCES public.project_stages(id) ON DELETE SET NULL,
  job_id uuid REFERENCES public.jobs(id) ON DELETE SET NULL,
  name text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  depends_on uuid[] NOT NULL DEFAULT '{}',
  assignee uuid,
  progress numeric NOT NULL DEFAULT 0,
  milestone boolean NOT NULL DEFAULT false,
  baseline_start date,
  baseline_end date,
  sort int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.payment_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider text NOT NULL,
  status text NOT NULL DEFAULT 'not_connected',
  account_ref text,
  display_name text,
  token_enc text,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, provider)
);

CREATE TABLE public.terminal_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  invoice_id uuid REFERENCES public.invoices(id) ON DELETE SET NULL,
  provider text NOT NULL,
  amount numeric NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  provider_ref text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.sync_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider text NOT NULL,
  entity text NOT NULL,
  record_id uuid,
  status text NOT NULL DEFAULT 'queued',
  external_id text,
  error text,
  attempts int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.org_lists, public.custom_field_defs, public.role_permissions, public.member_permission_overrides, public.doc_templates, public.project_tasks, public.payment_accounts, public.terminal_payments, public.sync_jobs TO authenticated;
GRANT ALL ON public.org_lists, public.custom_field_defs, public.role_permissions, public.member_permission_overrides, public.doc_templates, public.project_tasks, public.payment_accounts, public.terminal_payments, public.sync_jobs TO service_role;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['org_lists','custom_field_defs','role_permissions','member_permission_overrides','doc_templates','project_tasks','payment_accounts','terminal_payments','sync_jobs'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "Tenant isolation" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (org_id = public.current_org_id()) WITH CHECK (org_id = public.current_org_id() AND public.org_writable(org_id))', t);
    EXECUTE format('CREATE TRIGGER aa_set_org_id BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_org_id()', t);
  END LOOP;
END $$;

CREATE POLICY "Everyone reads lists" ON public.org_lists FOR SELECT TO authenticated USING (true);
CREATE POLICY "Office manages lists" ON public.org_lists FOR ALL TO authenticated USING (public.is_office(auth.uid())) WITH CHECK (public.is_office(auth.uid()));
CREATE POLICY "Everyone reads fields" ON public.custom_field_defs FOR SELECT TO authenticated USING (true);
CREATE POLICY "Office manages fields" ON public.custom_field_defs FOR ALL TO authenticated USING (public.is_office(auth.uid())) WITH CHECK (public.is_office(auth.uid()));
CREATE POLICY "Everyone reads permissions" ON public.role_permissions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage permissions" ON public.role_permissions FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Own overrides readable" ON public.member_permission_overrides FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_office(auth.uid()));
CREATE POLICY "Admins manage overrides" ON public.member_permission_overrides FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Office full access" ON public.doc_templates FOR ALL TO authenticated USING (public.is_office(auth.uid())) WITH CHECK (public.is_office(auth.uid()));
CREATE POLICY "Office full access" ON public.project_tasks FOR ALL TO authenticated USING (public.is_office(auth.uid())) WITH CHECK (public.is_office(auth.uid()));
CREATE POLICY "Assignee reads tasks" ON public.project_tasks FOR SELECT TO authenticated USING (assignee = auth.uid());
CREATE POLICY "Admins manage payment accounts" ON public.payment_accounts FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Office full access" ON public.terminal_payments FOR ALL TO authenticated USING (public.is_office(auth.uid())) WITH CHECK (public.is_office(auth.uid()));
CREATE POLICY "Office reads sync log" ON public.sync_jobs FOR ALL TO authenticated USING (public.is_office(auth.uid())) WITH CHECK (public.is_office(auth.uid()));
REVOKE SELECT (token_enc) ON public.payment_accounts FROM authenticated;
REVOKE SELECT (token_enc) ON public.integration_connections FROM authenticated;

-- Per-person preferences (not business-scoped)
CREATE TABLE public.user_preferences (
  user_id uuid PRIMARY KEY,
  landing text,
  theme text NOT NULL DEFAULT 'system',
  notify jsonb NOT NULL DEFAULT '{}'::jsonb,
  columns jsonb NOT NULL DEFAULT '{}'::jsonb,
  availability jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_preferences TO authenticated;
GRANT ALL ON public.user_preferences TO service_role;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own preferences" ON public.user_preferences FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own push subscriptions" ON public.push_subscriptions FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Knowledge base (platform-wide)
CREATE TABLE public.help_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  roles text[] NOT NULL DEFAULT ARRAY['owner','admin','office','staff'],
  page text,
  category text NOT NULL DEFAULT 'General',
  body text NOT NULL DEFAULT '',
  steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.help_articles TO authenticated, anon;
GRANT INSERT, UPDATE, DELETE ON public.help_articles TO authenticated;
GRANT ALL ON public.help_articles TO service_role;
ALTER TABLE public.help_articles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads help" ON public.help_articles FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "Platform edits help" ON public.help_articles FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());

CREATE TABLE public.help_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES public.help_articles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  helpful boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.help_feedback TO authenticated;
GRANT ALL ON public.help_feedback TO service_role;
ALTER TABLE public.help_feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own help feedback" ON public.help_feedback FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Platform reads help feedback" ON public.help_feedback FOR SELECT TO authenticated USING (public.is_platform_admin() OR user_id = auth.uid());

-- Platform helpers for demo businesses
CREATE OR REPLACE FUNCTION public.platform_demo_ids() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM organizations WHERE is_demo AND public.is_platform_admin();
$$;
REVOKE EXECUTE ON FUNCTION public.platform_demo_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.platform_demo_ids() TO authenticated;
