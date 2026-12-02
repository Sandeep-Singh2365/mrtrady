CREATE OR REPLACE FUNCTION public.generate_service_plan_jobs()
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p record; jid uuid; iid uuid; n integer := 0; s record; scope uuid;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    scope := public.current_org_id();
    IF scope IS NULL OR NOT public.is_office(auth.uid()) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  END IF;
  FOR p IN SELECT * FROM public.service_plans WHERE active AND next_visit <= current_date AND (end_date IS NULL OR next_visit <= end_date) AND (scope IS NULL OR org_id = scope) LOOP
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
END $function$;

CREATE OR REPLACE FUNCTION public.queue_followups()
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE s record; q record; n integer := 0; scope uuid;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    scope := public.current_org_id();
    IF scope IS NULL OR NOT public.is_office(auth.uid()) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  END IF;
  FOR s IN SELECT * FROM public.business_settings WHERE remind_quote AND (scope IS NULL OR org_id = scope) LOOP
    FOR q IN SELECT quotes.id, quotes.quote_no, quotes.client_id, c.email, c.name FROM public.quotes JOIN public.clients c ON c.id = quotes.client_id
      WHERE quotes.org_id = s.org_id AND quotes.status = 'sent' AND c.email IS NOT NULL AND (current_date - quotes.issue_date) = ANY(s.followup_days)
        AND NOT EXISTS (SELECT 1 FROM public.message_log m WHERE m.quote_id = quotes.id AND m.template_key = 'quote_followup' AND m.created_at::date = current_date)
    LOOP
      INSERT INTO public.message_log (channel, template_key, to_addr, subject, body, status, quote_id, client_id, org_id)
      VALUES ('email', 'quote_followup', q.email, 'Following up on quote ' || s.quote_prefix || q.quote_no, 'Hi ' || q.name || ', just checking in on the quote we sent. Happy to answer any questions. — ' || s.name, 'queued', q.id, q.client_id, s.org_id);
      n := n + 1;
    END LOOP;
  END LOOP;
  RETURN n;
END $function$;

GRANT EXECUTE ON FUNCTION public.generate_service_plan_jobs() TO authenticated;
GRANT EXECUTE ON FUNCTION public.queue_followups() TO authenticated;