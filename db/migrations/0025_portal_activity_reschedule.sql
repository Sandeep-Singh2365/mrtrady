ALTER TABLE public.audit_log ADD COLUMN IF NOT EXISTS changes jsonb;
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS custom_values jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.subcontractor_bills ADD COLUMN IF NOT EXISTS custom_values jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS audit_log_org_created_idx ON public.audit_log (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_entity_idx ON public.audit_log (entity_id);

CREATE OR REPLACE FUNCTION public.audit_row() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  n jsonb := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END;
  od jsonb := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END;
  r jsonb := coalesce(n, od);
  o uuid := (r->>'org_id')::uuid;
  diff jsonb := NULL;
  k text;
BEGIN
  IF o IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = o) THEN RETURN COALESCE(NEW, OLD); END IF;
  IF TG_OP = 'UPDATE' THEN
    diff := '{}'::jsonb;
    FOR k IN SELECT jsonb_object_keys(n) LOOP
      IF k NOT IN ('updated_at','badges','viewed_at','share_token','portal_token','feedback_token','track_token','accepted_signature','signature','custom_values')
         AND (n->k) IS DISTINCT FROM (od->k) THEN
        diff := diff || jsonb_build_object(k, jsonb_build_object('from', left(coalesce(od->>k,''),200), 'to', left(coalesce(n->>k,''),200)));
      END IF;
    END LOOP;
    IF diff = '{}'::jsonb THEN RETURN NEW; END IF;
  END IF;
  INSERT INTO public.audit_log (user_id, action, entity, entity_id, org_id, changes)
  VALUES (auth.uid(), lower(TG_OP), TG_TABLE_NAME, nullif(coalesce(r->>'id', r->>'user_id'),'')::uuid, o, diff);
  RETURN COALESCE(NEW, OLD);
END $$;
REVOKE EXECUTE ON FUNCTION public.audit_row() FROM PUBLIC, anon, authenticated;

DO $$ DECLARE t text; BEGIN
FOREACH t IN ARRAY ARRAY['organization_members','custom_roles','role_permissions','member_permission_overrides','invitations'] LOOP
  IF to_regclass('public.'||t) IS NOT NULL AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_'||t) THEN
    EXECUTE format('CREATE TRIGGER audit_%s AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.audit_row()', t, t);
  END IF;
END LOOP; END $$;

-- Dashboard figures computed in the database (invoker: tenant RLS applies)
CREATE OR REPLACE FUNCTION public.dashboard_summary()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO 'public'
AS $$
  WITH inv AS (
    SELECT i.id, i.status, i.paid_at,
      greatest(coalesce(s.sub,0) - least(greatest(coalesce(i.discount,0),0), coalesce(s.sub,0)),0) * (1 + coalesce(i.tax_rate,0)/100.0) AS total,
      coalesce((SELECT sum(amount) FROM payments p WHERE p.invoice_id = i.id),0) + coalesce((SELECT sum(amount) FROM credit_notes c WHERE c.invoice_id = i.id),0) AS settled
    FROM invoices i
    LEFT JOIN LATERAL (SELECT sum(qty*unit_price) sub FROM invoice_lines l WHERE l.invoice_id = i.id) s ON true
    WHERE i.org_id = current_org_id() AND (i.status IN ('sent','draft') OR (i.status = 'paid' AND i.paid_at >= date_trunc('month', now())))
  ), costs AS (
    SELECT coalesce((SELECT sum(amount) FROM expenses WHERE org_id = current_org_id() AND spent_on >= date_trunc('month', now())::date),0)
         + coalesce((SELECT sum(amount) FROM bills WHERE org_id = current_org_id() AND issue_date >= date_trunc('month', now())::date),0) AS c
  ), paid AS (SELECT coalesce(sum(total),0) v FROM inv WHERE status = 'paid')
  SELECT jsonb_build_object(
    'jobs_open', (SELECT count(*) FROM jobs WHERE org_id = current_org_id() AND NOT archived AND status IN ('work_order','in_progress')),
    'unscheduled', (SELECT count(*) FROM jobs WHERE org_id = current_org_id() AND NOT archived AND status IN ('work_order','quote') AND scheduled_start IS NULL),
    'quotes_open', (SELECT count(*) FROM quotes WHERE org_id = current_org_id() AND status = 'sent'),
    'requests_new', (SELECT count(*) FROM requests WHERE org_id = current_org_id() AND status = 'new'),
    'overdue', (SELECT count(*) FROM invoices WHERE org_id = current_org_id() AND status = 'sent' AND due_date < current_date),
    'outstanding', (SELECT round(coalesce(sum(greatest(total - settled,0)),0)::numeric,2) FROM inv WHERE status IN ('sent','draft')),
    'paid_month', (SELECT round(v::numeric,2) FROM paid),
    'costs_month', (SELECT round(c::numeric,2) FROM costs),
    'rating', (SELECT round(avg(rating)::numeric,2) FROM feedback WHERE org_id = current_org_id() AND created_at >= now() - interval '6 months')
  )
$$;
GRANT EXECUTE ON FUNCTION public.dashboard_summary() TO authenticated;

-- Reschedule a job: clash check, activity entry, optional client notice
CREATE OR REPLACE FUNCTION public.reschedule_job(_job uuid, _start timestamptz, _end timestamptz, _assignee uuid, _notify boolean DEFAULT false, _force boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO 'public'
AS $$
DECLARE j record; clashes jsonb; c record; e timestamptz := coalesce(_end, _start + interval '1 hour');
BEGIN
  SELECT * INTO j FROM jobs WHERE id = _job;
  IF NOT FOUND THEN RAISE EXCEPTION 'Job not found'; END IF;
  IF _start IS NOT NULL AND e <= _start THEN RAISE EXCEPTION 'Finish time must be after start time'; END IF;
  IF _start IS NOT NULL AND _assignee IS NOT NULL THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'job_no', x.job_no, 'title', x.title, 'start', x.scheduled_start)), '[]'::jsonb) INTO clashes
    FROM jobs x WHERE x.id <> _job AND x.assigned_to = _assignee AND NOT x.archived AND x.status NOT IN ('cancelled','completed','invoiced','paid')
      AND x.scheduled_start < e AND coalesce(x.scheduled_end, x.scheduled_start + interval '1 hour') > _start;
    IF jsonb_array_length(clashes) > 0 AND NOT _force THEN RETURN jsonb_build_object('ok', false, 'clashes', clashes); END IF;
  END IF;
  UPDATE jobs SET scheduled_start = _start, scheduled_end = CASE WHEN _start IS NULL THEN NULL ELSE e END, assigned_to = _assignee WHERE id = _job;
  INSERT INTO activity_log (job_id, user_id, message) VALUES (_job, auth.uid(),
    CASE WHEN _start IS NULL THEN 'Job unscheduled' ELSE 'Rescheduled to ' || to_char(_start AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon HH12:MI AM') END);
  IF _notify AND _start IS NOT NULL AND j.client_id IS NOT NULL THEN
    SELECT name, email, phone INTO c FROM clients WHERE id = j.client_id;
    IF c.email IS NOT NULL OR c.phone IS NOT NULL THEN
      INSERT INTO message_log (channel, template_key, to_addr, subject, body, status, job_id, client_id)
      VALUES (CASE WHEN c.email IS NOT NULL THEN 'email' ELSE 'sms' END, 'job_rescheduled', coalesce(c.email, c.phone),
        'Your booking has changed',
        'Hi ' || coalesce(c.name,'') || ', your job #' || j.job_no || ' (' || j.title || ') is now booked for ' || to_char(_start AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon at HH12:MI AM') || '.',
        'queued', _job, j.client_id);
    END IF;
  END IF;
  RETURN jsonb_build_object('ok', true, 'clashes', coalesce(clashes,'[]'::jsonb));
END $$;
REVOKE EXECUTE ON FUNCTION public.reschedule_job(uuid,timestamptz,timestamptz,uuid,boolean,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reschedule_job(uuid,timestamptz,timestamptz,uuid,boolean,boolean) TO authenticated;

ALTER TABLE public.variations ADD COLUMN IF NOT EXISTS client_response text;