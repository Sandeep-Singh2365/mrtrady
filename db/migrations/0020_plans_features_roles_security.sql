
-- ===== Plans become fully editable =====
ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS included_businesses integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS extra_business_price numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS multi_business_discount_pct numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS trial_days integer NOT NULL DEFAULT 14,
  ADD COLUMN IF NOT EXISTS grace_days integer NOT NULL DEFAULT 7,
  ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS is_default boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS description text;
UPDATE public.plans SET included_businesses = CASE id WHEN 'business' THEN 3 WHEN 'pro' THEN 2 ELSE 1 END,
  multi_business_discount_pct = 30, is_default = (id = 'pro');

CREATE POLICY "Platform owner manages plans" ON public.plans FOR ALL TO authenticated
  USING ((select public.is_platform_admin())) WITH CHECK ((select public.is_platform_admin()));
GRANT INSERT, UPDATE, DELETE ON public.plans TO authenticated;

-- ===== Feature catalogue =====
CREATE TABLE public.features (
  key text PRIMARY KEY,
  name text NOT NULL,
  description text,
  routes text[] NOT NULL DEFAULT '{}',
  sort integer NOT NULL DEFAULT 0
);
CREATE TABLE public.plan_features (
  plan_id text NOT NULL REFERENCES public.plans(id) ON DELETE CASCADE ON UPDATE CASCADE,
  feature_key text NOT NULL REFERENCES public.features(key) ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY (plan_id, feature_key)
);
CREATE TABLE public.org_feature_overrides (
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  feature_key text NOT NULL REFERENCES public.features(key) ON DELETE CASCADE ON UPDATE CASCADE,
  enabled boolean NOT NULL,
  note text,
  expires_at timestamptz,
  PRIMARY KEY (org_id, feature_key)
);
CREATE TABLE public.platform_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  legal_name text, trading_name text DEFAULT 'Mr Trady', abn text, acn text,
  address text, support_email text, phone text, updated_at timestamptz DEFAULT now()
);
INSERT INTO public.platform_settings (id) VALUES (true);

GRANT SELECT ON public.features, public.plan_features, public.platform_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.features, public.plan_features, public.platform_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.org_feature_overrides TO authenticated;
GRANT ALL ON public.features, public.plan_features, public.org_feature_overrides, public.platform_settings TO service_role;
ALTER TABLE public.features ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_feature_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public catalogue" ON public.features FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public catalogue" ON public.plan_features FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public company details" ON public.platform_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Platform owner edits" ON public.features FOR ALL TO authenticated USING ((select public.is_platform_admin())) WITH CHECK ((select public.is_platform_admin()));
CREATE POLICY "Platform owner edits" ON public.plan_features FOR ALL TO authenticated USING ((select public.is_platform_admin())) WITH CHECK ((select public.is_platform_admin()));
CREATE POLICY "Platform owner edits" ON public.platform_settings FOR UPDATE TO authenticated USING ((select public.is_platform_admin())) WITH CHECK ((select public.is_platform_admin()));
CREATE POLICY "Business reads own overrides" ON public.org_feature_overrides FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()) OR (select public.is_platform_admin()));
CREATE POLICY "Platform owner edits" ON public.org_feature_overrides FOR ALL TO authenticated USING ((select public.is_platform_admin())) WITH CHECK ((select public.is_platform_admin()));

INSERT INTO public.features (key, name, description, routes, sort) VALUES
 ('requests','Online booking & requests','Booking page and requests inbox','{/requests}',1),
 ('text_inbox','Two-way text inbox','Customer text conversations and call log','{/inbox}',2),
 ('service_plans','Service plans & recurring jobs','Repeat maintenance visits','{/service-plans}',3),
 ('contracts','Contracts & e-signing','Contracts customers sign online','{/contracts}',4),
 ('memberships','Memberships','Customer membership plans with card billing','{/memberships}',5),
 ('campaigns','Marketing campaigns','Bulk email/text campaigns','{/campaigns}',6),
 ('quality','Satisfaction & NPS','Feedback and NPS dashboard','{/quality}',7),
 ('accounting','In-house accounting','Payments, bills, expenses, P&L, BAS','{/accounting}',8),
 ('tax_sync','Tax reports & accounting sync','BAS, TPAR, Xero/MYOB/QuickBooks','{/tax-reports}',9),
 ('payroll','Payroll & ABA files','Award pay, payroll exports, ABA','{/payroll}',10),
 ('subcontractors','Subcontractors','Subcontractor access and bills','{/subcontractor-bills}',11),
 ('reports','Advanced reports','Profit, staff performance, lead sources','{/reports}',12),
 ('staff_map','Live staff map','See where your team is','{/map}',13),
 ('route_planner','Route planner','Plan daily driving routes','{/routes}',14),
 ('projects','Projects & Gantt','Stages, budgets, variations, claims, Gantt','{/projects}',15),
 ('price_files','Wholesaler price files','Import Reece, Tradelink and others','{/price-files}',16),
 ('catalog','Visual price book','Picture price book for quoting','{/catalog}',17),
 ('inventory','Inventory & purchase orders','Stock levels and supplier orders','{/inventory,/purchase-orders}',18),
 ('tools','Tools & plant','Tool register and test-and-tag','{/tools}',19),
 ('certificates','Compliance certificates','Electrical, plumbing and gas certificates','{/certificates}',20),
 ('forms','Forms & PDF forms','Custom forms and fillable PDFs','{/forms}',21),
 ('divisions','Divisions & brands','Multiple brands in one business','{/divisions}',22),
 ('multi_business','All my businesses view','Combined view across businesses','{/group}',23),
 ('integrations','Integrations','Accounting and payment connections','{/integrations}',24),
 ('activity_log','Activity log','Who did what, when','{/activity}',25),
 ('custom_roles','Custom staff roles','Create your own roles and rights','{}',26),
 ('custom_fields','Custom fields','Extra fields on records','{}',27),
 ('site_diagrams','Site diagrams','Draw site plans on jobs','{}',28),
 ('client_hub','Client Hub','Customer sign-in portal','{}',29),
 ('tap_to_pay','Tap to Pay & card terminal','Take card payments on the phone','{}',30);

INSERT INTO public.plan_features (plan_id, feature_key)
SELECT 'business', key FROM public.features;
INSERT INTO public.plan_features (plan_id, feature_key)
SELECT 'pro', key FROM public.features WHERE key NOT IN ('projects','payroll','divisions','multi_business','price_files','subcontractors','custom_roles','tools','activity_log');
INSERT INTO public.plan_features (plan_id, feature_key)
SELECT 'starter', key FROM public.features WHERE key IN ('requests','accounting','forms','custom_fields','site_diagrams','tap_to_pay','quality','catalog');

-- ===== Feature check used by the app and database rules =====
CREATE OR REPLACE FUNCTION public.has_feature(_org uuid, _key text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM org_feature_overrides x WHERE x.org_id = _org AND x.feature_key = _key AND (x.expires_at IS NULL OR x.expires_at > now()))
      THEN (SELECT enabled FROM org_feature_overrides x WHERE x.org_id = _org AND x.feature_key = _key)
    WHEN EXISTS (SELECT 1 FROM organizations o WHERE o.id = _org AND o.comped) THEN true
    ELSE EXISTS (SELECT 1 FROM subscriptions s JOIN plan_features pf ON pf.plan_id = s.plan_id WHERE s.org_id = _org AND pf.feature_key = _key)
  END $$;
REVOKE EXECUTE ON FUNCTION public.has_feature(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_feature(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.my_features()
RETURNS SETOF text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT f.key FROM features f WHERE public.has_feature(public.current_org_id(), f.key) $$;
REVOKE EXECUTE ON FUNCTION public.my_features() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_features() TO authenticated;

-- Plan-locked tables refuse new records and edits
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT * FROM (VALUES ('projects','projects'),('project_stages','projects'),('project_tasks','projects'),('progress_claims','projects'),
    ('contracts','contracts'),('memberships','memberships'),('campaigns','campaigns'),('certificates','certificates'),('tools','tools'),('tool_logs','tools'),
    ('subcontractor_bills','subcontractors'),('divisions','divisions'),('site_diagrams','site_diagrams'),('purchase_orders','inventory'),
    ('service_plans','service_plans')) v(tbl, feat)
  LOOP
    EXECUTE format('CREATE POLICY "Plan feature insert" ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (public.has_feature(org_id, %L))', t.tbl, t.feat);
    EXECUTE format('CREATE POLICY "Plan feature update" ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (public.has_feature(org_id, %L))', t.tbl, t.feat);
  END LOOP;
END $$;

-- Grace period follows the plan
CREATE OR REPLACE FUNCTION public.org_writable(_org uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM organizations o LEFT JOIN subscriptions s ON s.org_id = o.id LEFT JOIN plans p ON p.id = s.plan_id
    WHERE o.id = _org AND o.status = 'active' AND (
      o.comped
      OR s.status = 'active'
      OR (s.status = 'trialing' AND s.trial_ends_at > now())
      OR (s.status = 'past_due' AND coalesce(s.current_period_end, now()) + make_interval(days => coalesce(p.grace_days, 7)) > now()))) $$;

-- How many businesses one owner may run (best plan among the businesses they own)
CREATE OR REPLACE FUNCTION public.owner_business_limit(_user uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT greatest(1, coalesce(max(CASE WHEN o.comped THEN 9999 ELSE p.included_businesses END), 1))
  FROM organization_members m JOIN organizations o ON o.id = m.org_id
  LEFT JOIN subscriptions s ON s.org_id = o.id LEFT JOIN plans p ON p.id = s.plan_id
  WHERE m.user_id = _user AND m.role = 'owner' AND m.active AND NOT m.support $$;
CREATE OR REPLACE FUNCTION public.owner_business_count(_user uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM organization_members m JOIN organizations o ON o.id = m.org_id
  WHERE m.user_id = _user AND m.role = 'owner' AND m.active AND NOT m.support AND o.status <> 'deleted' $$;
REVOKE EXECUTE ON FUNCTION public.owner_business_limit(uuid), public.owner_business_count(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_business_limit(uuid), public.owner_business_count(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_organization(_name text, _trade text DEFAULT NULL::text, _country text DEFAULT 'AU'::text, _abn text DEFAULT NULL::text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $function$
DECLARE o uuid := gen_random_uuid(); base text; sl text; tpl uuid; pl record; owned int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF length(trim(coalesce(_name,''))) < 2 THEN RAISE EXCEPTION 'Business name is required'; END IF;
  owned := public.owner_business_count(auth.uid());
  -- Extra businesses each carry their own plan (with the multi-business discount); only a hard cap stops runaway creation.
  IF owned >= 50 THEN RAISE EXCEPTION 'Business limit reached. Contact support to add more.'; END IF;
  SELECT * INTO pl FROM plans WHERE active ORDER BY is_default DESC, sort LIMIT 1;
  base := trim(both '-' from regexp_replace(lower(_name), '[^a-z0-9]+', '-', 'g'));
  sl := base || '-' || substr(md5(o::text), 1, 5);
  INSERT INTO organizations (id, name, slug, trade, country, abn, created_by) VALUES (o, trim(_name), sl, _trade, coalesce(_country,'AU'), _abn, auth.uid());
  INSERT INTO organization_members (org_id, user_id, role) VALUES (o, auth.uid(), 'owner');
  INSERT INTO subscriptions (org_id, plan_id, status, trial_ends_at) VALUES (o, coalesce(pl.id, 'pro'), 'trialing', now() + make_interval(days => coalesce(pl.trial_days, 14)));
  INSERT INTO business_settings (org_id, name, abn, country, tax_rate) VALUES (o, trim(_name), _abn, coalesce(_country,'AU'), CASE WHEN _country = 'NZ' THEN 15 ELSE 10 END);
  SELECT org_id INTO tpl FROM organizations x JOIN message_templates mt ON mt.org_id = x.id ORDER BY x.created_at LIMIT 1;
  IF tpl IS NOT NULL THEN
    INSERT INTO message_templates (key, name, channel, subject, body, org_id) SELECT key, name, channel, subject, body, o FROM message_templates WHERE org_id = tpl;
  END IF;
  UPDATE profiles SET active_org_id = o WHERE id = auth.uid();
  RETURN o;
END $function$;

-- ===== Custom staff roles =====
CREATE TABLE public.custom_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 60),
  base_role text NOT NULL DEFAULT 'staff' CHECK (base_role IN ('office','staff')),
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.custom_roles TO authenticated;
GRANT ALL ON public.custom_roles TO service_role;
ALTER TABLE public.custom_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant isolation" ON public.custom_roles AS RESTRICTIVE FOR ALL TO authenticated
  USING (org_id = (select public.current_org_id())) WITH CHECK (org_id = (select public.current_org_id()) AND public.org_writable(org_id));
CREATE POLICY "Members read roles" ON public.custom_roles FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()));
CREATE POLICY "Admins manage roles" ON public.custom_roles FOR ALL TO authenticated
  USING (public.org_role(org_id) IN ('owner','admin')) WITH CHECK (public.org_role(org_id) IN ('owner','admin') AND public.has_feature(org_id, 'custom_roles'));

ALTER TABLE public.organization_members ADD COLUMN IF NOT EXISTS custom_role_id uuid REFERENCES public.custom_roles(id) ON DELETE SET NULL;
ALTER TABLE public.invitations ADD COLUMN IF NOT EXISTS custom_role_id uuid REFERENCES public.custom_roles(id) ON DELETE SET NULL;

-- ===== Replace loose read rules with own-business rules =====
DROP POLICY IF EXISTS "settings read" ON public.business_settings;
CREATE POLICY "Members read settings" ON public.business_settings FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()));
DROP POLICY IF EXISTS "Staff read catalog" ON public.catalog_packages;
CREATE POLICY "Members read catalog" ON public.catalog_packages FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()));
DROP POLICY IF EXISTS "Everyone reads fields" ON public.custom_field_defs;
CREATE POLICY "Members read fields" ON public.custom_field_defs FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()));
DROP POLICY IF EXISTS "Staff read divisions" ON public.divisions;
CREATE POLICY "Members read divisions" ON public.divisions FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()));
DROP POLICY IF EXISTS "staff read form fields" ON public.form_fields;
CREATE POLICY "Members read form fields" ON public.form_fields FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()));
DROP POLICY IF EXISTS "Members read templates" ON public.form_templates;
CREATE POLICY "Members read form templates" ON public.form_templates FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()));
DROP POLICY IF EXISTS "staff read forms" ON public.forms;
CREATE POLICY "Members read forms" ON public.forms FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()));
DROP POLICY IF EXISTS "staff read items" ON public.items;
CREATE POLICY "Members read items" ON public.items FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()));
DROP POLICY IF EXISTS "Staff read queues" ON public.job_queues;
CREATE POLICY "Members read queues" ON public.job_queues FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()));
DROP POLICY IF EXISTS "Staff see templates" ON public.job_templates;
CREATE POLICY "Members read job templates" ON public.job_templates FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()));
DROP POLICY IF EXISTS "Everyone reads lists" ON public.org_lists;
CREATE POLICY "Members read lists" ON public.org_lists FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()));
DROP POLICY IF EXISTS "Everyone reads permissions" ON public.role_permissions;
CREATE POLICY "Members read permissions" ON public.role_permissions FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()));
DROP POLICY IF EXISTS "Everyone reads tags" ON public.tags;
CREATE POLICY "Members read tags" ON public.tags FOR SELECT TO authenticated USING (org_id = (select public.current_org_id()));

-- ===== Text replies: look up a customer by number without scanning everyone =====
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS phone_digits text
  GENERATED ALWAYS AS (right(regexp_replace(coalesce(phone,''), '\D', '', 'g'), 9)) STORED;
CREATE INDEX IF NOT EXISTS clients_phone_digits_idx ON public.clients (phone_digits);

-- ===== Account connections: each sign-in link works once =====
CREATE TABLE public.oauth_state_used (
  sig text PRIMARY KEY,
  used_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.oauth_state_used TO service_role;
ALTER TABLE public.oauth_state_used ENABLE ROW LEVEL SECURITY;

-- ===== Background-only functions: not callable by signed-in users =====
REVOKE EXECUTE ON FUNCTION public.generate_recurring_jobs(), public.generate_service_plan_jobs(), public.queue_followups(), public.queue_reminders(), public.refresh_auto_badges() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.apply_stock_movement(), public.audit_row(), public.handle_new_user(), public.invoice_line_stock(), public.job_auto_badges(),
  public.on_feedback_created(), public.on_payment_created(), public.on_quote_responded(), public.on_request_created(), public.safety_touch_job(), public.set_doc_no(), public.set_org_id() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_office(text, text, text) FROM PUBLIC, anon, authenticated;
