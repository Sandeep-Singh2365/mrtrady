
-- ===== Core tenancy tables =====
CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  trade text,
  country text NOT NULL DEFAULT 'AU',
  abn text,
  join_code text NOT NULL UNIQUE DEFAULT upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  comped boolean NOT NULL DEFAULT false,
  onboarded boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'staff' CHECK (role IN ('owner','admin','office','staff')),
  active boolean NOT NULL DEFAULT true,
  support boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, user_id)
);
CREATE TABLE public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'staff' CHECK (role IN ('admin','office','staff')),
  token text NOT NULL UNIQUE DEFAULT md5(gen_random_uuid()::text),
  invited_by uuid,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days',
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.plans (
  id text PRIMARY KEY,
  name text NOT NULL,
  monthly_price numeric NOT NULL,
  yearly_price numeric NOT NULL,
  included_seats integer NOT NULL,
  extra_seat_price numeric NOT NULL DEFAULT 15,
  sms_included integer NOT NULL DEFAULT 0,
  features jsonb NOT NULL DEFAULT '[]',
  sort integer NOT NULL DEFAULT 0
);
CREATE TABLE public.subscriptions (
  org_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  plan_id text NOT NULL REFERENCES public.plans(id) DEFAULT 'pro',
  billing_interval text NOT NULL DEFAULT 'month' CHECK (billing_interval IN ('month','year')),
  status text NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing','active','past_due','canceled')),
  trial_ends_at timestamptz DEFAULT now() + interval '14 days',
  current_period_end timestamptz,
  extra_seats integer NOT NULL DEFAULT 0,
  coupon text,
  provider text,
  provider_customer text,
  provider_subscription text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.coupons (
  code text PRIMARY KEY,
  percent_off integer NOT NULL CHECK (percent_off BETWEEN 1 AND 100),
  months integer NOT NULL DEFAULT 1,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.organizations, public.organization_members, public.subscriptions, public.platform_admins TO authenticated;
GRANT UPDATE ON public.organizations TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.organization_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invitations, public.coupons, public.announcements TO authenticated;
GRANT SELECT ON public.plans TO anon, authenticated;
GRANT ALL ON public.organizations, public.organization_members, public.invitations, public.platform_admins, public.plans, public.subscriptions, public.coupons, public.announcements TO service_role;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS active_org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;

INSERT INTO public.plans (id, name, monthly_price, yearly_price, included_seats, extra_seat_price, sms_included, features, sort) VALUES
 ('starter','Starter',39,390,1,15,50,'["Jobs, quotes & invoices","Online booking","Client portal","In-house accounting"]',1),
 ('pro','Pro',79,790,5,15,250,'["Everything in Starter","Dispatch & maps","Timesheets & payroll","Forms, safety & certificates","Memberships & service plans"]',2),
 ('business','Business',149,1490,15,15,1000,'["Everything in Pro","Projects & progress claims","Divisions & brands","Multi-business reporting","Priority support"]',3);

-- ===== Helper functions =====
CREATE OR REPLACE FUNCTION public.current_org_for(_user uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(
    (SELECT m.org_id FROM organization_members m JOIN profiles p ON p.id = m.user_id
      WHERE m.user_id = _user AND m.active AND m.org_id = p.active_org_id LIMIT 1),
    (SELECT m.org_id FROM organization_members m WHERE m.user_id = _user AND m.active ORDER BY m.created_at LIMIT 1))
$$;
CREATE OR REPLACE FUNCTION public.current_org_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT public.current_org_for(auth.uid()) $$;
CREATE OR REPLACE FUNCTION public.is_org_member(_org uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM organization_members WHERE org_id = _org AND user_id = auth.uid() AND active) $$;
CREATE OR REPLACE FUNCTION public.org_role(_org uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM organization_members WHERE org_id = _org AND user_id = auth.uid() AND active LIMIT 1 $$;
CREATE OR REPLACE FUNCTION public.is_platform_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM platform_admins WHERE user_id = auth.uid()) $$;
CREATE OR REPLACE FUNCTION public.shares_org(_other uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM organization_members a JOIN organization_members b ON a.org_id = b.org_id
    WHERE a.user_id = auth.uid() AND b.user_id = _other AND a.active) $$;
CREATE OR REPLACE FUNCTION public.seat_limit(_org uuid) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN o.comped THEN 9999 ELSE coalesce(p.included_seats, 1) + coalesce(s.extra_seats, 0) END
  FROM organizations o LEFT JOIN subscriptions s ON s.org_id = o.id LEFT JOIN plans p ON p.id = s.plan_id WHERE o.id = _org $$;
CREATE OR REPLACE FUNCTION public.seat_count(_org uuid) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM organization_members WHERE org_id = _org AND active AND NOT support $$;
CREATE OR REPLACE FUNCTION public.org_writable(_org uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM organizations o LEFT JOIN subscriptions s ON s.org_id = o.id
    WHERE o.id = _org AND o.status = 'active' AND (
      o.comped
      OR s.status = 'active'
      OR (s.status = 'trialing' AND s.trial_ends_at > now())
      OR (s.status = 'past_due' AND coalesce(s.current_period_end, now()) + interval '7 days' > now()))) $$;

-- Role helpers now read the member's role in their active business
CREATE OR REPLACE FUNCTION public.is_office(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM organization_members WHERE user_id = _user_id AND active
    AND org_id = public.current_org_for(_user_id) AND role IN ('owner','admin','office')) $$;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM organization_members WHERE user_id = _user_id AND active
    AND org_id = public.current_org_for(_user_id)
    AND CASE _role WHEN 'admin' THEN role IN ('owner','admin') WHEN 'office' THEN role = 'office' ELSE role = 'staff' END) $$;

-- ===== Policies on tenancy tables =====
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members read org" ON public.organizations FOR SELECT TO authenticated USING (public.is_org_member(id) OR public.is_platform_admin());
CREATE POLICY "Owners update org" ON public.organizations FOR UPDATE TO authenticated USING (public.org_role(id) IN ('owner','admin')) WITH CHECK (public.org_role(id) IN ('owner','admin'));
CREATE POLICY "Members read members" ON public.organization_members FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_org_member(org_id) OR public.is_platform_admin());
CREATE POLICY "Admins manage members" ON public.organization_members FOR UPDATE TO authenticated
  USING (public.org_role(org_id) = 'owner' OR (public.org_role(org_id) = 'admin' AND role <> 'owner'))
  WITH CHECK (public.org_role(org_id) = 'owner' OR (public.org_role(org_id) = 'admin' AND role <> 'owner'));
CREATE POLICY "Admins remove members" ON public.organization_members FOR DELETE TO authenticated
  USING (user_id <> auth.uid() AND (public.org_role(org_id) = 'owner' OR (public.org_role(org_id) = 'admin' AND role <> 'owner')));
CREATE POLICY "Office manage invites" ON public.invitations FOR ALL TO authenticated
  USING (public.org_role(org_id) IN ('owner','admin','office')) WITH CHECK (public.org_role(org_id) IN ('owner','admin','office') AND role <> 'admin' OR public.org_role(org_id) IN ('owner','admin'));
CREATE POLICY "Self read platform admin" ON public.platform_admins FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Anyone reads plans" ON public.plans FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Members read subscription" ON public.subscriptions FOR SELECT TO authenticated USING (public.is_org_member(org_id) OR public.is_platform_admin());
CREATE POLICY "Platform admin coupons" ON public.coupons FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());
CREATE POLICY "Read active announcements" ON public.announcements FOR SELECT TO authenticated USING (active OR public.is_platform_admin());
CREATE POLICY "Platform admin announcements" ON public.announcements FOR ALL TO authenticated USING (public.is_platform_admin()) WITH CHECK (public.is_platform_admin());

-- Profiles: only people who share a business
DROP POLICY IF EXISTS "profiles read" ON public.profiles;
CREATE POLICY "profiles read shared" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR public.shares_org(id) OR public.is_platform_admin());
DROP POLICY IF EXISTS "profiles update own or admin" ON public.profiles;
CREATE POLICY "profiles update own or admin" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid() OR (public.has_role(auth.uid(),'admin') AND public.shares_org(id)));

-- ===== business_settings per business =====
ALTER TABLE public.business_settings DROP CONSTRAINT IF EXISTS business_settings_id_check;
CREATE SEQUENCE IF NOT EXISTS public.business_settings_id_seq START 2 OWNED BY public.business_settings.id;
ALTER TABLE public.business_settings ALTER COLUMN id SET DEFAULT nextval('public.business_settings_id_seq');
GRANT USAGE ON SEQUENCE public.business_settings_id_seq TO service_role;
ALTER TABLE public.business_settings ADD COLUMN IF NOT EXISTS payid text, ADD COLUMN IF NOT EXISTS bpay_biller text, ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'AU';

-- ===== Default business + move existing data =====
DO $$
DECLARE d uuid := gen_random_uuid(); bname text; t text; owner_id uuid;
BEGIN
  SELECT coalesce(nullif(name,''), 'My Business') INTO bname FROM public.business_settings ORDER BY id LIMIT 1;
  INSERT INTO public.organizations (id, name, slug, comped, onboarded) VALUES (d, coalesce(bname,'My Business'), 'default', true, true);
  INSERT INTO public.subscriptions (org_id, plan_id, status, trial_ends_at) VALUES (d, 'business', 'active', NULL);

  SELECT ur.user_id INTO owner_id FROM public.user_roles ur JOIN public.profiles p ON p.id = ur.user_id WHERE ur.role = 'admin' ORDER BY p.created_at LIMIT 1;
  INSERT INTO public.organization_members (org_id, user_id, role)
    SELECT d, p.id, CASE WHEN p.id = owner_id THEN 'owner'
      WHEN EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.id AND r.role = 'admin') THEN 'admin'
      WHEN EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.id AND r.role = 'office') THEN 'office'
      ELSE 'staff' END
    FROM public.profiles p;
  UPDATE public.profiles SET active_org_id = d;
  INSERT INTO public.platform_admins (user_id) SELECT DISTINCT user_id FROM public.user_roles WHERE role = 'admin' AND EXISTS (SELECT 1 FROM public.profiles WHERE id = user_id);

  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN
    ('organizations','organization_members','invitations','platform_admins','plans','subscriptions','coupons','announcements','profiles','user_roles')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS org_id uuid NOT NULL DEFAULT %L REFERENCES public.organizations(id) ON DELETE CASCADE', t, d);
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN org_id DROP DEFAULT', t);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (org_id)', t || '_org_idx', t);
  END LOOP;
END $$;

ALTER TABLE public.business_settings ADD CONSTRAINT business_settings_org_unique UNIQUE (org_id);
ALTER TABLE public.message_templates DROP CONSTRAINT IF EXISTS message_templates_key_key;
ALTER TABLE public.message_templates ADD CONSTRAINT message_templates_org_key UNIQUE (org_id, key);
ALTER TABLE public.tags DROP CONSTRAINT IF EXISTS tags_name_key;
ALTER TABLE public.tags ADD CONSTRAINT tags_org_name UNIQUE (org_id, name);

-- ===== Fill org_id automatically on insert =====
CREATE OR REPLACE FUNCTION public.set_org_id() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE j jsonb := to_jsonb(NEW); v uuid; k text; parent text;
BEGIN
  IF NEW.org_id IS NOT NULL THEN RETURN NEW; END IF;
  v := public.current_org_id();
  IF v IS NULL THEN
    FOREACH k IN ARRAY ARRAY['job_id','invoice_id','quote_id','client_id','project_id','po_id','form_id','item_id','tool_id','membership_id'] LOOP
      IF j ? k AND (j->>k) IS NOT NULL THEN
        parent := CASE k WHEN 'job_id' THEN 'jobs' WHEN 'invoice_id' THEN 'invoices' WHEN 'quote_id' THEN 'quotes'
          WHEN 'client_id' THEN 'clients' WHEN 'project_id' THEN 'projects' WHEN 'po_id' THEN 'purchase_orders'
          WHEN 'form_id' THEN 'forms' WHEN 'item_id' THEN 'items' WHEN 'tool_id' THEN 'tools' ELSE 'memberships' END;
        EXECUTE format('SELECT org_id FROM public.%I WHERE id = $1', parent) INTO v USING (j->>k)::uuid;
        EXIT WHEN v IS NOT NULL;
      END IF;
    END LOOP;
  END IF;
  IF v IS NULL THEN v := nullif(current_setting('app.org_id', true), '')::uuid; END IF;
  NEW.org_id := v;
  RETURN NEW;
END $$;

-- Per-business document numbers
CREATE OR REPLACE FUNCTION public.set_doc_no() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE col text := TG_ARGV[0]; n integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(TG_TABLE_NAME || NEW.org_id::text));
  EXECUTE format('SELECT coalesce(max(%I),0)+1 FROM public.%I WHERE org_id = $1', col, TG_TABLE_NAME) INTO n USING NEW.org_id;
  NEW := jsonb_populate_record(NEW, jsonb_build_object(col, n));
  RETURN NEW;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN
    ('organizations','organization_members','invitations','platform_admins','plans','subscriptions','coupons','announcements','profiles','user_roles')
  LOOP
    EXECUTE format('CREATE TRIGGER aa_set_org_id BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_org_id()', t);
    EXECUTE format('CREATE POLICY "Tenant isolation" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (org_id = public.current_org_id()) WITH CHECK (org_id = public.current_org_id() AND public.org_writable(org_id))', t);
  END LOOP;
END $$;
CREATE TRIGGER ab_doc_no BEFORE INSERT ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.set_doc_no('job_no');
CREATE TRIGGER ab_doc_no BEFORE INSERT ON public.quotes FOR EACH ROW EXECUTE FUNCTION public.set_doc_no('quote_no');
CREATE TRIGGER ab_doc_no BEFORE INSERT ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.set_doc_no('invoice_no');
CREATE TRIGGER ab_doc_no BEFORE INSERT ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.set_doc_no('po_no');

-- ===== Make background functions business-aware =====
CREATE OR REPLACE FUNCTION public.audit_row() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.audit_log (user_id, action, entity, entity_id, org_id)
  VALUES (auth.uid(), lower(TG_OP), TG_TABLE_NAME, CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END,
    (to_jsonb(coalesce(NEW, OLD))->>'org_id')::uuid);
  RETURN COALESCE(NEW, OLD);
END $$;
CREATE OR REPLACE FUNCTION public.on_request_created() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN PERFORM set_config('app.org_id', NEW.org_id::text, true);
  PERFORM public.notify_office('New job request', NEW.name || ': ' || left(NEW.description, 120), '/requests'); RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public.on_payment_created() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN PERFORM set_config('app.org_id', NEW.org_id::text, true);
  PERFORM public.notify_office('Payment received', '$' || NEW.amount || ' via ' || NEW.method, '/invoices/' || NEW.invoice_id); RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public.on_quote_responded() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('accepted','declined') THEN
    PERFORM set_config('app.org_id', NEW.org_id::text, true);
    PERFORM public.notify_office('Quote #' || NEW.quote_no || ' ' || NEW.status::text, coalesce(NEW.accepted_name,''), '/quotes/' || NEW.id);
  END IF; RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public.on_feedback_created() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE j record; s record;
BEGIN
  PERFORM set_config('app.org_id', NEW.org_id::text, true);
  SELECT jobs.job_no, jobs.client_id, c.email, c.name INTO j FROM public.jobs LEFT JOIN public.clients c ON c.id = jobs.client_id WHERE jobs.id = NEW.job_id;
  SELECT * INTO s FROM public.business_settings WHERE org_id = NEW.org_id;
  PERFORM public.notify_office('Feedback: ' || NEW.rating || '/5', 'Job #' || j.job_no || coalesce(' — ' || NEW.comment, ''), '/jobs/' || NEW.job_id);
  IF NEW.rating >= 4 AND s.review_url IS NOT NULL AND j.email IS NOT NULL THEN
    INSERT INTO public.message_log (channel, template_key, to_addr, subject, body, status, job_id, client_id)
    VALUES ('email', 'review_request', j.email, 'Would you leave us a review?', 'Hi ' || coalesce(j.name,'') || ', thanks for the great feedback! It would mean a lot if you shared it here: ' || s.review_url, 'queued', NEW.job_id, j.client_id);
  END IF;
  RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION public.queue_followups() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s record; q record; n integer := 0;
BEGIN
  FOR s IN SELECT * FROM public.business_settings WHERE remind_quote LOOP
    FOR q IN SELECT quotes.id, quotes.quote_no, quotes.client_id, c.email, c.name FROM public.quotes JOIN public.clients c ON c.id = quotes.client_id
      WHERE quotes.org_id = s.org_id AND quotes.status = 'sent' AND c.email IS NOT NULL AND (current_date - quotes.issue_date) = ANY(s.followup_days)
        AND NOT EXISTS (SELECT 1 FROM public.message_log m WHERE m.quote_id = quotes.id AND m.template_key = 'quote_followup' AND m.created_at::date = current_date)
    LOOP
      INSERT INTO public.message_log (channel, template_key, to_addr, subject, body, status, quote_id, client_id)
      VALUES ('email', 'quote_followup', q.email, 'Following up on quote ' || s.quote_prefix || q.quote_no, 'Hi ' || q.name || ', just checking in on the quote we sent. Happy to answer any questions. — ' || s.name, 'queued', q.id, q.client_id);
      n := n + 1;
    END LOOP;
  END LOOP;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.queue_reminders() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s record; n integer := 0; c integer;
BEGIN
  FOR s IN SELECT * FROM public.business_settings LOOP
    IF s.remind_booking THEN
      INSERT INTO message_log(channel, template_key, to_addr, subject, body, job_id, client_id)
      SELECT 'email','booking_reminder', c.email, 'Reminder: booking tomorrow', 'Hi '||c.name||', a reminder that job #'||j.job_no||' ('||j.title||') is booked for '||to_char(j.scheduled_start,'DD Mon HH12:MI AM')||'.', j.id, c.id
      FROM jobs j JOIN clients c ON c.id = j.client_id
      WHERE j.org_id = s.org_id AND j.scheduled_start::date = current_date + 1 AND j.status IN ('work_order')
        AND NOT EXISTS (SELECT 1 FROM message_log m WHERE m.job_id = j.id AND m.template_key = 'booking_reminder' AND m.created_at::date = current_date);
      GET DIAGNOSTICS c = row_count; n := n + c;
    END IF;
    IF s.remind_overdue THEN
      INSERT INTO message_log(channel, template_key, to_addr, subject, body, invoice_id, client_id)
      SELECT 'email','overdue_reminder', c.email, 'Overdue invoice '||s.invoice_prefix||i.invoice_no, 'Hi '||c.name||', invoice '||s.invoice_prefix||i.invoice_no||' is now '||(current_date-i.due_date)||' days overdue.', i.id, c.id
      FROM invoices i JOIN clients c ON c.id = i.client_id
      WHERE i.org_id = s.org_id AND i.status = 'sent' AND i.due_date IS NOT NULL AND (current_date - i.due_date) IN (3,7,14);
    END IF;
  END LOOP;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.generate_service_plan_jobs() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p record; jid uuid; iid uuid; n integer := 0; s record;
BEGIN
  FOR p IN SELECT * FROM public.service_plans WHERE active AND next_visit <= current_date AND (end_date IS NULL OR next_visit <= end_date) LOOP
    SELECT * INTO s FROM public.business_settings WHERE org_id = p.org_id;
    INSERT INTO public.jobs (client_id, site_id, title, status, scheduled_start, service_plan_id, org_id)
    VALUES (p.client_id, p.site_id, p.job_title, 'work_order', (p.next_visit + time '08:00')::timestamptz, p.id, p.org_id) RETURNING id INTO jid;
    IF p.price > 0 THEN
      INSERT INTO public.invoices (client_id, job_id, tax_rate, due_date, org_id) VALUES (p.client_id, jid, coalesce(s.tax_rate,10), current_date + coalesce(s.payment_terms_days,14), p.org_id) RETURNING id INTO iid;
      INSERT INTO public.invoice_lines (invoice_id, description, qty, unit_price, sort, org_id) VALUES (iid, p.name || ' — scheduled service', 1, p.price, 0, p.org_id);
    END IF;
    UPDATE public.service_plans SET next_visit = CASE WHEN unit = 'week' THEN next_visit + (every * 7) ELSE (next_visit + make_interval(months => every))::date END WHERE id = p.id;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- New sign-ups only get a profile; they create or join a business next
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), new.email);
  RETURN new;
END $$;
COMMENT ON TABLE public.user_roles IS 'DEPRECATED: roles now live in organization_members (per business)';

-- ===== Onboarding & membership RPCs =====
CREATE OR REPLACE FUNCTION public.create_organization(_name text, _trade text DEFAULT NULL, _country text DEFAULT 'AU', _abn text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o uuid := gen_random_uuid(); base text; sl text; tpl uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF length(trim(coalesce(_name,''))) < 2 THEN RAISE EXCEPTION 'Business name is required'; END IF;
  base := trim(both '-' from regexp_replace(lower(_name), '[^a-z0-9]+', '-', 'g'));
  sl := base || '-' || substr(md5(o::text), 1, 5);
  INSERT INTO organizations (id, name, slug, trade, country, abn, created_by) VALUES (o, trim(_name), sl, _trade, coalesce(_country,'AU'), _abn, auth.uid());
  INSERT INTO organization_members (org_id, user_id, role) VALUES (o, auth.uid(), 'owner');
  INSERT INTO subscriptions (org_id, plan_id, status) VALUES (o, 'pro', 'trialing');
  INSERT INTO business_settings (org_id, name, abn, country, tax_rate) VALUES (o, trim(_name), _abn, coalesce(_country,'AU'), CASE WHEN _country = 'NZ' THEN 15 ELSE 10 END);
  SELECT org_id INTO tpl FROM organizations x JOIN message_templates mt ON mt.org_id = x.id ORDER BY x.created_at LIMIT 1;
  IF tpl IS NOT NULL THEN
    INSERT INTO message_templates (key, name, channel, subject, body, org_id) SELECT key, name, channel, subject, body, o FROM message_templates WHERE org_id = tpl;
  END IF;
  UPDATE profiles SET active_org_id = o WHERE id = auth.uid();
  RETURN o;
END $$;

CREATE OR REPLACE FUNCTION public.switch_organization(_org uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_org_member(_org) THEN RAISE EXCEPTION 'Not a member of that business'; END IF;
  UPDATE profiles SET active_org_id = _org WHERE id = auth.uid();
END $$;

CREATE OR REPLACE FUNCTION public.accept_invitation(_token text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i record; em text;
BEGIN
  SELECT email INTO em FROM auth.users WHERE id = auth.uid();
  SELECT * INTO i FROM invitations WHERE token = _token AND accepted_at IS NULL AND expires_at > now();
  IF i IS NULL THEN RAISE EXCEPTION 'This invite has expired or was already used'; END IF;
  IF lower(i.email) <> lower(coalesce(em,'')) THEN RAISE EXCEPTION 'This invite was sent to a different email address'; END IF;
  IF NOT EXISTS (SELECT 1 FROM organization_members WHERE org_id = i.org_id AND user_id = auth.uid()) THEN
    IF public.seat_count(i.org_id) >= public.seat_limit(i.org_id) THEN RAISE EXCEPTION 'This business has used all its user seats. Ask the owner to add a seat.'; END IF;
    INSERT INTO organization_members (org_id, user_id, role) VALUES (i.org_id, auth.uid(), i.role);
  END IF;
  UPDATE invitations SET accepted_at = now() WHERE id = i.id;
  UPDATE profiles SET active_org_id = i.org_id WHERE id = auth.uid();
  RETURN i.org_id;
END $$;

CREATE OR REPLACE FUNCTION public.join_organization(_code text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o uuid;
BEGIN
  SELECT id INTO o FROM organizations WHERE join_code = upper(trim(_code)) AND status = 'active';
  IF o IS NULL THEN RAISE EXCEPTION 'That join code was not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM organization_members WHERE org_id = o AND user_id = auth.uid()) THEN
    IF public.seat_count(o) >= public.seat_limit(o) THEN RAISE EXCEPTION 'This business has used all its user seats. Ask the owner to add a seat.'; END IF;
    INSERT INTO organization_members (org_id, user_id, role) VALUES (o, auth.uid(), 'staff');
  END IF;
  UPDATE profiles SET active_org_id = o WHERE id = auth.uid();
  RETURN o;
END $$;

-- ===== Platform admin RPCs =====
CREATE OR REPLACE FUNCTION public.platform_overview()
RETURNS TABLE (id uuid, name text, slug text, status text, comped boolean, created_at timestamptz, plan_id text, sub_status text, billing_interval text, trial_ends_at timestamptz, extra_seats integer, members integer, jobs integer, invoices integer, last_activity timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
  RETURN QUERY SELECT o.id, o.name, o.slug, o.status, o.comped, o.created_at, s.plan_id, s.status, s.billing_interval, s.trial_ends_at, coalesce(s.extra_seats,0),
    (SELECT count(*)::int FROM organization_members m WHERE m.org_id = o.id AND m.active AND NOT m.support),
    (SELECT count(*)::int FROM jobs j WHERE j.org_id = o.id),
    (SELECT count(*)::int FROM invoices i WHERE i.org_id = o.id),
    (SELECT max(a.created_at) FROM audit_log a WHERE a.org_id = o.id)
  FROM organizations o LEFT JOIN subscriptions s ON s.org_id = o.id ORDER BY o.created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.platform_update_org(_org uuid, _status text DEFAULT NULL, _comped boolean DEFAULT NULL, _extend_trial_days integer DEFAULT NULL, _plan text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
  UPDATE organizations SET status = coalesce(_status, status), comped = coalesce(_comped, comped) WHERE id = _org;
  IF _extend_trial_days IS NOT NULL THEN
    UPDATE subscriptions SET status = 'trialing', trial_ends_at = greatest(coalesce(trial_ends_at, now()), now()) + make_interval(days => _extend_trial_days), updated_at = now() WHERE org_id = _org;
  END IF;
  IF _plan IS NOT NULL THEN UPDATE subscriptions SET plan_id = _plan, updated_at = now() WHERE org_id = _org; END IF;
  INSERT INTO audit_log (user_id, action, entity, entity_id, org_id) VALUES (auth.uid(), 'platform_update', 'organizations', _org, _org);
END $$;

CREATE OR REPLACE FUNCTION public.platform_support_access(_org uuid, _on boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF _on THEN
    INSERT INTO organization_members (org_id, user_id, role, support) VALUES (_org, auth.uid(), 'admin', true) ON CONFLICT (org_id, user_id) DO NOTHING;
    UPDATE profiles SET active_org_id = _org WHERE id = auth.uid();
    INSERT INTO audit_log (user_id, action, entity, entity_id, org_id) VALUES (auth.uid(), 'support_sign_in', 'organizations', _org, _org);
  ELSE
    DELETE FROM organization_members WHERE org_id = _org AND user_id = auth.uid() AND support;
    INSERT INTO audit_log (user_id, action, entity, entity_id, org_id) VALUES (auth.uid(), 'support_sign_out', 'organizations', _org, _org);
    UPDATE profiles SET active_org_id = NULL WHERE id = auth.uid() AND active_org_id = _org;
  END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public.set_org_id(), public.set_doc_no() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_organization(text,text,text,text), public.switch_organization(uuid), public.accept_invitation(text), public.join_organization(text), public.platform_overview(), public.platform_update_org(uuid,text,boolean,integer,text), public.platform_support_access(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_organization(text,text,text,text), public.switch_organization(uuid), public.accept_invitation(text), public.join_organization(text), public.platform_overview(), public.platform_update_org(uuid,text,boolean,integer,text), public.platform_support_access(uuid,boolean), public.current_org_id(), public.org_writable(uuid), public.seat_limit(uuid), public.seat_count(uuid), public.is_platform_admin() TO authenticated;
