CREATE UNIQUE INDEX IF NOT EXISTS jobs_org_no_uidx ON public.jobs (org_id, job_no);
CREATE UNIQUE INDEX IF NOT EXISTS quotes_org_no_uidx ON public.quotes (org_id, quote_no);
CREATE UNIQUE INDEX IF NOT EXISTS invoices_org_no_uidx ON public.invoices (org_id, invoice_no);
CREATE UNIQUE INDEX IF NOT EXISTS purchase_orders_org_no_uidx ON public.purchase_orders (org_id, po_no);

ALTER TABLE public.quote_lines ADD CONSTRAINT quote_lines_nonneg CHECK (qty >= 0 AND unit_price >= 0) NOT VALID;
ALTER TABLE public.invoice_lines ADD CONSTRAINT invoice_lines_nonneg CHECK (qty >= 0 AND unit_price >= 0) NOT VALID;
ALTER TABLE public.po_lines ADD CONSTRAINT po_lines_nonneg CHECK (qty >= 0 AND unit_cost >= 0) NOT VALID;

CREATE INDEX IF NOT EXISTS jobs_org_status_idx ON public.jobs (org_id, status, scheduled_start);
CREATE INDEX IF NOT EXISTS jobs_org_client_idx ON public.jobs (org_id, client_id);
CREATE INDEX IF NOT EXISTS invoices_org_status_idx ON public.invoices (org_id, status, due_date);
CREATE INDEX IF NOT EXISTS invoices_org_client_idx ON public.invoices (org_id, client_id);
CREATE INDEX IF NOT EXISTS quotes_org_status_idx ON public.quotes (org_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS clients_org_name_idx ON public.clients (org_id, name);

CREATE OR REPLACE FUNCTION public.queue_reminders()
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE s record; n integer := 0; c integer; scope uuid;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    scope := public.current_org_id();
    IF scope IS NULL OR NOT public.is_office(auth.uid()) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  END IF;
  FOR s IN SELECT * FROM public.business_settings WHERE scope IS NULL OR org_id = scope LOOP
    IF s.remind_booking THEN
      INSERT INTO message_log(channel, template_key, to_addr, subject, body, job_id, client_id, org_id)
      SELECT 'email','booking_reminder', c.email, 'Reminder: booking tomorrow', 'Hi '||c.name||', a reminder that job #'||j.job_no||' ('||j.title||') is booked for '||to_char(j.scheduled_start,'DD Mon HH12:MI AM')||'.', j.id, c.id, s.org_id
      FROM jobs j JOIN clients c ON c.id = j.client_id
      WHERE j.org_id = s.org_id AND j.scheduled_start::date = current_date + 1 AND j.status IN ('work_order')
        AND NOT EXISTS (SELECT 1 FROM message_log m WHERE m.job_id = j.id AND m.template_key = 'booking_reminder' AND m.created_at::date = current_date);
      GET DIAGNOSTICS c = row_count; n := n + c;
    END IF;
    IF s.remind_overdue THEN
      INSERT INTO message_log(channel, template_key, to_addr, subject, body, invoice_id, client_id, org_id)
      SELECT 'email','overdue_reminder', c.email, 'Overdue invoice '||s.invoice_prefix||i.invoice_no, 'Hi '||c.name||', invoice '||s.invoice_prefix||i.invoice_no||' is now '||(current_date-i.due_date)||' days overdue.', i.id, c.id, s.org_id
      FROM invoices i JOIN clients c ON c.id = i.client_id
      WHERE i.org_id = s.org_id AND i.status = 'sent' AND i.due_date IS NOT NULL AND (current_date - i.due_date) IN (3,7,14)
        AND NOT EXISTS (SELECT 1 FROM message_log m WHERE m.invoice_id = i.id AND m.template_key = 'overdue_reminder' AND m.created_at::date = current_date);
      GET DIAGNOSTICS c = row_count; n := n + c;
    END IF;
  END LOOP;
  RETURN n;
END $function$;

CREATE OR REPLACE FUNCTION public.generate_recurring_jobs()
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare r record; j record; n integer := 0; dur interval; scope uuid;
begin
  if auth.uid() is not null then
    scope := public.current_org_id();
    if scope is null or not public.is_office(auth.uid()) then raise exception 'Not allowed'; end if;
  end if;
  for r in select * from recurring_rules where active and next_date <= current_date + 14 and (end_date is null or next_date <= end_date) and (scope is null or org_id = scope) loop
    select * into j from jobs where id = r.job_id;
    if j.id is null then continue; end if;
    dur := coalesce(j.scheduled_end - j.scheduled_start, interval '2 hours');
    insert into jobs(org_id, client_id, site_id, title, description, status, assigned_to, scheduled_start, scheduled_end, recurring_rule_id, created_by)
    values (j.org_id, j.client_id, j.site_id, j.title, j.description, 'work_order', j.assigned_to,
      (r.next_date + coalesce(j.scheduled_start::time, time '08:00')), (r.next_date + coalesce(j.scheduled_start::time, time '08:00')) + dur, r.id, j.created_by);
    update recurring_rules set next_date = case unit when 'month' then (next_date + make_interval(months => every))::date else (next_date + make_interval(weeks => every))::date end where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.create_organization(_name text, _trade text DEFAULT NULL::text, _country text DEFAULT 'AU'::text, _abn text DEFAULT NULL::text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE o uuid := gen_random_uuid(); base text; sl text; tpl uuid; pl record; owned int; lim int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF length(trim(coalesce(_name,''))) < 2 THEN RAISE EXCEPTION 'Business name is required'; END IF;
  owned := public.owner_business_count(auth.uid());
  lim := public.owner_business_limit(auth.uid());
  IF owned > 0 AND owned >= lim AND NOT EXISTS (
       SELECT 1 FROM organization_members m JOIN subscriptions s ON s.org_id = m.org_id JOIN plans p ON p.id = s.plan_id
       WHERE m.user_id = auth.uid() AND m.role = 'owner' AND m.active AND coalesce(p.extra_business_price,0) > 0) THEN
    RAISE EXCEPTION 'Your plan allows % business(es). Upgrade to add another.', lim;
  END IF;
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

CREATE OR REPLACE FUNCTION public.dashboard_summary()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'jobs_open', (SELECT count(*) FROM jobs WHERE org_id = current_org_id() AND NOT archived AND status IN ('work_order','in_progress')),
    'unscheduled', (SELECT count(*) FROM jobs WHERE org_id = current_org_id() AND NOT archived AND status = 'work_order' AND scheduled_start IS NULL),
    'quotes_open', (SELECT count(*) FROM quotes WHERE org_id = current_org_id() AND status = 'sent'),
    'overdue', (SELECT count(*) FROM invoices WHERE org_id = current_org_id() AND status = 'sent' AND due_date < current_date)
  )
$$;
GRANT EXECUTE ON FUNCTION public.dashboard_summary() TO authenticated;

REVOKE ALL ON public.oauth_state_used FROM anon, authenticated;
GRANT ALL ON public.oauth_state_used TO service_role;
DROP POLICY IF EXISTS "Server only" ON public.oauth_state_used;
CREATE POLICY "Server only" ON public.oauth_state_used FOR ALL TO service_role USING (true) WITH CHECK (true);