
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS support_access_until timestamptz;

CREATE OR REPLACE FUNCTION public.set_support_access(_hours integer)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o uuid := public.current_org_id(); until_ts timestamptz;
BEGIN
  IF o IS NULL OR public.org_role(o) <> 'owner' THEN RAISE EXCEPTION 'Only the business owner can change support access'; END IF;
  IF _hours IS NULL OR _hours <= 0 THEN
    until_ts := NULL;
    DELETE FROM organization_members WHERE org_id = o AND support;
  ELSE
    until_ts := now() + make_interval(hours => least(_hours, 24*14));
  END IF;
  UPDATE organizations SET support_access_until = until_ts WHERE id = o;
  INSERT INTO audit_log (user_id, action, entity, entity_id, org_id) VALUES (auth.uid(), CASE WHEN until_ts IS NULL THEN 'support_access_revoked' ELSE 'support_access_granted' END, 'organizations', o, o);
  RETURN until_ts;
END $$;
REVOKE ALL ON FUNCTION public.set_support_access(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_support_access(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.platform_support_access(_org uuid, _on boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE owner_id uuid; owner_email text; org_name text;
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF _on THEN
    IF NOT EXISTS (SELECT 1 FROM organizations WHERE id = _org AND (is_demo OR (support_access_until IS NOT NULL AND support_access_until > now()))) THEN
      RAISE EXCEPTION 'The business owner has not allowed support access';
    END IF;
    INSERT INTO organization_members (org_id, user_id, role, support) VALUES (_org, auth.uid(), 'admin', true) ON CONFLICT (org_id, user_id) DO NOTHING;
    UPDATE profiles SET active_org_id = _org WHERE id = auth.uid();
    INSERT INTO audit_log (user_id, action, entity, entity_id, org_id) VALUES (auth.uid(), 'support_sign_in', 'organizations', _org, _org);
    SELECT m.user_id, u.email, o.name INTO owner_id, owner_email, org_name
      FROM organization_members m JOIN auth.users u ON u.id = m.user_id JOIN organizations o ON o.id = m.org_id
      WHERE m.org_id = _org AND m.role = 'owner' AND NOT m.support LIMIT 1;
    IF owner_id IS NOT NULL THEN
      INSERT INTO notifications (user_id, title, body, link, org_id) VALUES (owner_id, 'Mr Trady support opened your business', 'A support team member signed in under the access you allowed. It is recorded in your Activity log.', '/activity', _org);
      IF owner_email IS NOT NULL THEN
        INSERT INTO message_log (channel, template_key, to_addr, subject, body, status, org_id)
        VALUES ('email', 'support_access', owner_email, 'Support signed in to ' || coalesce(org_name,'your business'), 'A Mr Trady support team member signed in to your business at ' || to_char(now() AT TIME ZONE 'Australia/Sydney','DD Mon YYYY HH12:MI am') || ' (Sydney time), using the support access you allowed. You can switch support access off at any time in Settings.', 'queued', _org);
      END IF;
    END IF;
  ELSE
    DELETE FROM organization_members WHERE org_id = _org AND user_id = auth.uid() AND support;
    INSERT INTO audit_log (user_id, action, entity, entity_id, org_id) VALUES (auth.uid(), 'support_sign_out', 'organizations', _org, _org);
    UPDATE profiles SET active_org_id = NULL WHERE id = auth.uid() AND active_org_id = _org;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.expire_support_access()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n integer;
BEGIN
  DELETE FROM organization_members m USING organizations o
   WHERE m.org_id = o.id AND m.support AND NOT o.is_demo AND (o.support_access_until IS NULL OR o.support_access_until <= now());
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.expire_support_access() FROM public, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.claim_outbox(integer) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.generate_recurring_jobs() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.generate_service_plan_jobs() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.queue_reminders() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.queue_followups() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_outbox(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.generate_recurring_jobs() TO service_role;
GRANT EXECUTE ON FUNCTION public.generate_service_plan_jobs() TO service_role;
GRANT EXECUTE ON FUNCTION public.queue_reminders() TO service_role;
GRANT EXECUTE ON FUNCTION public.queue_followups() TO service_role;

CREATE OR REPLACE FUNCTION public.global_search(_q text, _limit integer DEFAULT 6)
RETURNS TABLE(kind text, id uuid, label text, sub text) LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO 'public' AS $$
  WITH t AS (SELECT nullif(trim(regexp_replace(coalesce(_q,''), '[%_\\]', ' ', 'g')), '') AS q,
                    nullif(regexp_replace(coalesce(_q,''), '\D', '', 'g'), '') AS digits)
  (SELECT 'client'::text AS kind, c.id, c.name AS label, coalesce(c.phone, c.email, c.billing_address) AS sub FROM clients c, t
    WHERE t.q IS NOT NULL AND (c.name ILIKE '%'||t.q||'%' OR c.phone ILIKE '%'||t.q||'%' OR c.email ILIKE '%'||t.q||'%' OR c.billing_address ILIKE '%'||t.q||'%')
    ORDER BY c.name LIMIT _limit)
  UNION ALL
  (SELECT 'site', s.client_id, s.address, (SELECT name FROM clients WHERE id = s.client_id) FROM client_sites s, t
    WHERE t.q IS NOT NULL AND s.address ILIKE '%'||t.q||'%' LIMIT _limit)
  UNION ALL
  (SELECT 'job', j.id, '#'||j.job_no||' '||j.title, j.status::text FROM jobs j, t
    WHERE t.q IS NOT NULL AND (j.title ILIKE '%'||t.q||'%' OR (t.digits IS NOT NULL AND length(t.digits) < 10 AND j.job_no = t.digits::int))
    ORDER BY (t.digits IS NOT NULL AND length(t.digits) < 10 AND j.job_no = t.digits::int) DESC, j.created_at DESC LIMIT _limit)
  UNION ALL
  (SELECT 'quote', x.id, 'Quote '||x.quote_no, x.status::text FROM quotes x, t
    WHERE t.digits IS NOT NULL AND length(t.digits) < 10 AND x.quote_no = t.digits::int LIMIT _limit)
  UNION ALL
  (SELECT 'invoice', i.id, 'Invoice '||i.invoice_no, i.status::text FROM invoices i, t
    WHERE t.digits IS NOT NULL AND length(t.digits) < 10 AND i.invoice_no = t.digits::int LIMIT _limit)
$$;
GRANT EXECUTE ON FUNCTION public.global_search(text, integer) TO authenticated;

ALTER TABLE public.business_settings ADD COLUMN IF NOT EXISTS billing_increment_min integer NOT NULL DEFAULT 15;
ALTER TABLE public.business_settings ADD COLUMN IF NOT EXISTS booking_windows jsonb NOT NULL DEFAULT '[{"label":"8am – 10am","start":"08:00","end":"10:00"},{"label":"10am – 12pm","start":"10:00","end":"12:00"},{"label":"12pm – 2pm","start":"12:00","end":"14:00"},{"label":"2pm – 4pm","start":"14:00","end":"16:00"}]'::jsonb;
ALTER TABLE public.business_settings ADD COLUMN IF NOT EXISTS booking_capacity integer NOT NULL DEFAULT 2;
ALTER TABLE public.requests ADD COLUMN IF NOT EXISTS preferred_window text;

CREATE OR REPLACE FUNCTION public.invoice_job(_job uuid, _due date)
RETURNS uuid LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE j record; iid uuid; hrs numeric; rate numeric; tax numeric; inc numeric; n int:=0;
BEGIN
  PERFORM public.require_permission('edit_invoices');
  SELECT * INTO j FROM public.jobs WHERE id=_job AND org_id=public.current_org_id() FOR UPDATE;
  IF j.id IS NULL THEN RAISE EXCEPTION 'Job not found'; END IF;
  SELECT id INTO iid FROM public.invoices WHERE job_id=_job AND status IN ('draft','sent') ORDER BY created_at DESC LIMIT 1;
  IF iid IS NOT NULL THEN RAISE EXCEPTION 'An open invoice already exists for this job'; END IF;
  SELECT coalesce(tax_rate,10), greatest(coalesce(billing_increment_min,15),1) INTO tax, inc FROM public.business_settings WHERE org_id=j.org_id;
  inc := coalesce(inc,15);
  INSERT INTO public.invoices(client_id,job_id,division_id,tax_rate,due_date) VALUES(j.client_id,j.id,j.division_id,coalesce(tax,10),_due) RETURNING id INTO iid;
  SELECT coalesce(sum(extract(epoch FROM (ended_at-started_at))/60.0),0) INTO hrs FROM public.job_time_entries WHERE job_id=_job AND ended_at IS NOT NULL;
  IF hrs>0 THEN
    hrs := ceil(hrs/inc)*inc/60.0;
    SELECT unit_price INTO rate FROM public.items WHERE kind='labour' AND org_id=j.org_id AND active ORDER BY unit_price DESC LIMIT 1;
    INSERT INTO public.invoice_lines(invoice_id,description,qty,unit_price,sort) VALUES(iid,'Labour — ' || j.title,round(hrs,2),coalesce(rate,0),0);
    n:=1;
  END IF;
  INSERT INTO public.invoice_lines(invoice_id,description,qty,unit_price,sort,item_id)
  SELECT iid,description,qty,unit_price,n+row_number() OVER(ORDER BY created_at,id),item_id FROM public.job_materials WHERE job_id=_job AND NOT invoiced;
  UPDATE public.job_materials SET invoiced=true WHERE job_id=_job AND NOT invoiced;
  UPDATE public.jobs SET status='invoiced' WHERE id=_job AND status IN ('work_order','in_progress','completed');
  INSERT INTO public.activity_log(job_id,user_id,message) VALUES(_job,auth.uid(),'Invoice created');
  RETURN iid;
END $$;

CREATE OR REPLACE FUNCTION public.complete_job(_job uuid, _invoice boolean, _due date)
RETURNS uuid LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE j record;
BEGIN
  SELECT * INTO j FROM public.jobs WHERE id=_job AND org_id=public.current_org_id() FOR UPDATE;
  IF j.id IS NULL THEN RAISE EXCEPTION 'Job not found'; END IF;
  IF NOT (public.is_office(auth.uid()) OR public.is_assigned(_job, auth.uid())) THEN RAISE EXCEPTION 'You are not assigned to this job'; END IF;
  UPDATE public.job_time_entries SET ended_at = now() WHERE job_id=_job AND ended_at IS NULL AND user_id = auth.uid();
  IF j.status IN ('work_order','in_progress') THEN
    UPDATE public.jobs SET status='completed', completed_at = coalesce(completed_at, now()) WHERE id=_job;
    INSERT INTO public.activity_log(job_id,user_id,message) VALUES(_job,auth.uid(),'Job completed');
  END IF;
  IF _invoice THEN RETURN public.invoice_job(_job, _due); END IF;
  RETURN NULL;
END $$;
GRANT EXECUTE ON FUNCTION public.complete_job(uuid, boolean, date) TO authenticated;

CREATE TABLE public.staff_licences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  kind text NOT NULL,
  licence_no text,
  state text,
  expires_on date,
  notes text,
  alerted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_licences TO authenticated;
GRANT ALL ON public.staff_licences TO service_role;
ALTER TABLE public.staff_licences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant isolation" ON public.staff_licences AS RESTRICTIVE FOR ALL TO authenticated USING (org_id = (SELECT public.current_org_id())) WITH CHECK (org_id = (SELECT public.current_org_id()) AND public.org_writable(org_id));
CREATE POLICY "Office full access" ON public.staff_licences FOR ALL TO authenticated USING ((SELECT public.is_office(auth.uid()))) WITH CHECK ((SELECT public.is_office(auth.uid())));
CREATE POLICY "Own licences" ON public.staff_licences FOR ALL TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE INDEX staff_licences_org_expiry ON public.staff_licences(org_id, expires_on);

CREATE TABLE public.medical_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  blood_group text, allergies text, conditions text, medications text,
  emergency_name text, emergency_phone text, doctor text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.medical_cards TO authenticated;
GRANT ALL ON public.medical_cards TO service_role;
ALTER TABLE public.medical_cards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant isolation" ON public.medical_cards AS RESTRICTIVE FOR ALL TO authenticated USING (org_id = (SELECT public.current_org_id())) WITH CHECK (org_id = (SELECT public.current_org_id()) AND public.org_writable(org_id));
CREATE POLICY "Office read" ON public.medical_cards FOR SELECT TO authenticated USING ((SELECT public.is_office(auth.uid())));
CREATE POLICY "Own card" ON public.medical_cards FOR ALL TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE TABLE public.chemical_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  product text NOT NULL, active_ingredient text, apvma_no text, batch_no text,
  dilution text, rate text, amount_used text, area text, target_pest text, method text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chemical_applications TO authenticated;
GRANT ALL ON public.chemical_applications TO service_role;
ALTER TABLE public.chemical_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant isolation" ON public.chemical_applications AS RESTRICTIVE FOR ALL TO authenticated USING (org_id = (SELECT public.current_org_id())) WITH CHECK (org_id = (SELECT public.current_org_id()) AND public.org_writable(org_id));
CREATE POLICY "Office full access" ON public.chemical_applications FOR ALL TO authenticated USING ((SELECT public.is_office(auth.uid()))) WITH CHECK ((SELECT public.is_office(auth.uid())));
CREATE POLICY "Staff job chemicals" ON public.chemical_applications FOR ALL TO authenticated USING (public.is_assigned(job_id, (SELECT auth.uid()))) WITH CHECK (public.is_assigned(job_id, (SELECT auth.uid())));
CREATE INDEX chemical_applications_job ON public.chemical_applications(job_id);

CREATE TABLE public.weather_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  temp_c numeric, wind_kmh numeric, wind_dir numeric, humidity numeric, rain_mm numeric,
  lat double precision, lng double precision,
  captured_by uuid DEFAULT auth.uid(),
  captured_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weather_snapshots TO authenticated;
GRANT ALL ON public.weather_snapshots TO service_role;
ALTER TABLE public.weather_snapshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant isolation" ON public.weather_snapshots AS RESTRICTIVE FOR ALL TO authenticated USING (org_id = (SELECT public.current_org_id())) WITH CHECK (org_id = (SELECT public.current_org_id()) AND public.org_writable(org_id));
CREATE POLICY "Office full access" ON public.weather_snapshots FOR ALL TO authenticated USING ((SELECT public.is_office(auth.uid()))) WITH CHECK ((SELECT public.is_office(auth.uid())));
CREATE POLICY "Staff job weather" ON public.weather_snapshots FOR ALL TO authenticated USING (public.is_assigned(job_id, (SELECT auth.uid()))) WITH CHECK (public.is_assigned(job_id, (SELECT auth.uid())));
CREATE INDEX weather_snapshots_job ON public.weather_snapshots(job_id);

CREATE TRIGGER aa_set_org_id BEFORE INSERT ON public.chemical_applications FOR EACH ROW EXECUTE FUNCTION public.set_org_id();
CREATE TRIGGER aa_set_org_id BEFORE INSERT ON public.weather_snapshots FOR EACH ROW EXECUTE FUNCTION public.set_org_id();

CREATE OR REPLACE FUNCTION public.queue_licence_alerts()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n integer;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('queue_licence_alerts')) THEN RETURN 0; END IF;
  WITH due AS (
    SELECT l.id, l.org_id, l.user_id, l.kind, l.expires_on FROM staff_licences l
    WHERE l.expires_on IS NOT NULL AND l.expires_on <= current_date + 30 AND l.alerted_at IS NULL
    FOR UPDATE SKIP LOCKED
  ), ins AS (
    INSERT INTO notifications (user_id, title, body, link, org_id)
    SELECT d.user_id, d.kind || ' expires ' || to_char(d.expires_on,'DD Mon YYYY'), 'Renew it before it lapses.', '/staff', d.org_id FROM due d
    UNION ALL
    SELECT NULL, coalesce((SELECT full_name FROM profiles WHERE id = d.user_id),'Staff') || ': ' || d.kind || ' expires ' || to_char(d.expires_on,'DD Mon YYYY'), 'Staff licence due for renewal.', '/staff', d.org_id FROM due d
    RETURNING 1
  )
  UPDATE staff_licences SET alerted_at = now() WHERE id IN (SELECT id FROM due);
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.queue_licence_alerts() FROM public, anon, authenticated;
SELECT cron.schedule('licence-alerts-daily', '15 21 * * *', 'SELECT public.queue_licence_alerts(); SELECT public.expire_support_access();');

ALTER TABLE public.call_logs ADD COLUMN IF NOT EXISTS job_id uuid REFERENCES public.jobs(id) ON DELETE SET NULL;
ALTER TABLE public.call_logs ADD COLUMN IF NOT EXISTS recording_url text;
ALTER TABLE public.call_logs ADD COLUMN IF NOT EXISTS provider_sid text;
CREATE INDEX IF NOT EXISTS call_logs_job ON public.call_logs(job_id);
CREATE UNIQUE INDEX IF NOT EXISTS call_logs_provider_sid ON public.call_logs(provider_sid) WHERE provider_sid IS NOT NULL;

ALTER TABLE public.job_notes ADD COLUMN IF NOT EXISTS mentions uuid[] NOT NULL DEFAULT '{}';
CREATE OR REPLACE FUNCTION public.notify_note_mentions()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  INSERT INTO notifications (user_id, title, body, link, org_id)
  SELECT DISTINCT m, 'You were mentioned on a job', left(NEW.body, 140), '/jobs/' || NEW.job_id, NEW.org_id
  FROM unnest(NEW.mentions) m
  WHERE m <> coalesce(NEW.author_id, '00000000-0000-0000-0000-000000000000'::uuid)
    AND EXISTS (SELECT 1 FROM organization_members om WHERE om.org_id = NEW.org_id AND om.user_id = m AND om.active);
  RETURN NEW;
END $$;
CREATE TRIGGER job_notes_mentions AFTER INSERT ON public.job_notes FOR EACH ROW WHEN (cardinality(NEW.mentions) > 0) EXECUTE FUNCTION public.notify_note_mentions();

ALTER TABLE public.form_fields ADD COLUMN IF NOT EXISTS rules jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.form_fields ADD COLUMN IF NOT EXISTS options text[];

CREATE OR REPLACE FUNCTION public.job_diary(_job uuid, _limit integer DEFAULT 300)
RETURNS TABLE(kind text, ref_id uuid, at timestamptz, user_id uuid, title text, body text, path text, meta jsonb)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO 'public' AS $$
  SELECT d.* FROM (
    SELECT 'note'::text AS kind, n.id AS ref_id, n.created_at AS at, n.author_id AS user_id, 'Note'::text AS title, n.body AS body, NULL::text AS path, jsonb_build_object('mentions', n.mentions) AS meta FROM job_notes n WHERE n.job_id = _job
    UNION ALL SELECT 'photo', p.id, p.created_at, p.uploaded_by, coalesce(initcap(p.tag), 'Photo'), NULL, p.path, '{}'::jsonb FROM job_photos p WHERE p.job_id = _job
    UNION ALL SELECT 'voice', v.id, v.created_at, v.user_id, 'Voice memo', v.transcript, v.path, '{}'::jsonb FROM voice_memos v WHERE v.job_id = _job
    UNION ALL SELECT 'message', m.id, m.created_at, NULL, initcap(m.channel) || ' to ' || coalesce(m.to_addr,''), m.body, NULL, jsonb_build_object('status', m.status) FROM message_log m WHERE m.job_id = _job
    UNION ALL SELECT 'call', c.id, c.created_at, c.user_id, initcap(coalesce(c.direction,'')) || ' call ' || coalesce(c.phone,''), c.notes, c.recording_url, jsonb_build_object('duration_s', c.duration_s) FROM call_logs c WHERE c.job_id = _job
    UNION ALL SELECT 'activity', a.id, a.created_at, a.user_id, a.message, NULL, NULL, '{}'::jsonb FROM activity_log a WHERE a.job_id = _job
    UNION ALL SELECT 'time', t.id, t.started_at, t.user_id, CASE WHEN t.ended_at IS NULL THEN 'On site (timer running)' ELSE 'Time on site' END, NULL, NULL, jsonb_build_object('minutes', round(extract(epoch FROM (coalesce(t.ended_at, now()) - t.started_at))/60)) FROM job_time_entries t WHERE t.job_id = _job
    UNION ALL SELECT 'form', f.id, f.created_at, f.created_by, 'Chemical: ' || f.product, concat_ws(' · ', f.target_pest, f.rate, f.area), NULL, '{}'::jsonb FROM chemical_applications f WHERE f.job_id = _job
    UNION ALL SELECT 'weather', w.id, w.captured_at, w.captured_by, 'Weather captured', concat(w.temp_c, '°C · wind ', w.wind_kmh, ' km/h · humidity ', w.humidity, '%'), NULL, jsonb_build_object('wind_kmh', w.wind_kmh) FROM weather_snapshots w WHERE w.job_id = _job
  ) d ORDER BY d.at DESC LIMIT _limit
$$;
GRANT EXECUTE ON FUNCTION public.job_diary(uuid, integer) TO authenticated;
