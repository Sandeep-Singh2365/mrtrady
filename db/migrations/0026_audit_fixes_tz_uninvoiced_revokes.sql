CREATE OR REPLACE FUNCTION public.reschedule_job(_job uuid, _start timestamp with time zone, _end timestamp with time zone, _assignee uuid, _notify boolean DEFAULT false, _force boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE j record; clashes jsonb; c record; e timestamptz := coalesce(_end, _start + interval '1 hour'); tz text;
BEGIN
  SELECT * INTO j FROM jobs WHERE id = _job;
  IF NOT FOUND THEN RAISE EXCEPTION 'Job not found'; END IF;
  SELECT coalesce(nullif(timezone,''), 'Australia/Sydney') INTO tz FROM business_settings WHERE org_id = j.org_id;
  tz := coalesce(tz, 'Australia/Sydney');
  IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = tz) THEN tz := 'Australia/Sydney'; END IF;
  IF _start IS NOT NULL AND e <= _start THEN RAISE EXCEPTION 'Finish time must be after start time'; END IF;
  IF _start IS NOT NULL AND _assignee IS NOT NULL THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'job_no', x.job_no, 'title', x.title, 'start', x.scheduled_start)), '[]'::jsonb) INTO clashes
    FROM jobs x WHERE x.id <> _job AND x.assigned_to = _assignee AND NOT x.archived AND x.status NOT IN ('cancelled','completed','invoiced','paid')
      AND x.scheduled_start < e AND coalesce(x.scheduled_end, x.scheduled_start + interval '1 hour') > _start;
    IF jsonb_array_length(clashes) > 0 AND NOT _force THEN RETURN jsonb_build_object('ok', false, 'clashes', clashes); END IF;
  END IF;
  UPDATE jobs SET scheduled_start = _start, scheduled_end = CASE WHEN _start IS NULL THEN NULL ELSE e END, assigned_to = _assignee WHERE id = _job;
  INSERT INTO activity_log (job_id, user_id, message) VALUES (_job, auth.uid(),
    CASE WHEN _start IS NULL THEN 'Job unscheduled' ELSE 'Rescheduled to ' || to_char(_start AT TIME ZONE tz, 'Dy DD Mon HH12:MI AM') END);
  IF _notify AND _start IS NOT NULL AND j.client_id IS NOT NULL THEN
    SELECT name, email, phone INTO c FROM clients WHERE id = j.client_id;
    IF c.email IS NOT NULL OR c.phone IS NOT NULL THEN
      INSERT INTO message_log (channel, template_key, to_addr, subject, body, status, job_id, client_id)
      VALUES (CASE WHEN c.email IS NOT NULL THEN 'email' ELSE 'sms' END, 'job_rescheduled', coalesce(c.email, c.phone),
        'Your booking has changed',
        'Hi ' || coalesce(c.name,'') || ', your job #' || j.job_no || ' (' || j.title || ') is now booked for ' || to_char(_start AT TIME ZONE tz, 'Dy DD Mon at HH12:MI AM') || '.',
        'queued', _job, j.client_id);
    END IF;
  END IF;
  RETURN jsonb_build_object('ok', true, 'clashes', coalesce(clashes,'[]'::jsonb));
END $function$;

CREATE OR REPLACE FUNCTION public.uninvoiced_completed_jobs()
 RETURNS TABLE(id uuid, status job_status, client_id uuid, title text)
 LANGUAGE sql STABLE SET search_path TO 'public'
AS $$
  SELECT j.id, j.status, j.client_id, j.title FROM jobs j
  WHERE j.status = 'completed' AND NOT j.archived
    AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.job_id = j.id)
  ORDER BY j.job_no LIMIT 500
$$;
REVOKE ALL ON FUNCTION public.uninvoiced_completed_jobs() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.uninvoiced_completed_jobs() TO authenticated;

-- Trigger/cron-only functions: nobody calls them directly.
DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['apply_stock_movement()','audit_row()','handle_new_user()','invoice_line_stock()','job_auto_badges()',
    'on_feedback_created()','on_payment_created()','on_quote_responded()','on_request_created()','safety_touch_job()','set_doc_no()','set_org_id()',
    'generate_service_plan_jobs()','queue_followups()','refresh_auto_badges()','notify_office(text,text,text)'] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%s FROM public, anon, authenticated', f);
  END LOOP;
  -- Signed-in helpers: no anonymous access.
  FOREACH f IN ARRAY ARRAY['accept_invitation(text)','create_organization(text,text,text,text)','current_org_for(uuid)','current_org_id()',
    'generate_recurring_jobs()','has_feature(uuid,text)','has_role(uuid,app_role)','is_assigned(uuid,uuid)','is_office(uuid)','is_org_member(uuid)',
    'is_platform_admin()','join_organization(text)','my_business_summary()','my_features()','org_role(uuid)','org_writable(uuid)',
    'owner_business_count(uuid)','owner_business_limit(uuid)','platform_demo_ids()','platform_overview()','platform_support_access(uuid,boolean)',
    'platform_update_org(uuid,text,boolean,integer,text)','queue_reminders()','seat_count(uuid)','seat_limit(uuid)','shares_org(uuid)',
    'storage_path_allowed(text)','switch_organization(uuid)'] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%s FROM public, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', f);
  END LOOP;
END $$;