ALTER TABLE public.staff_locations ADD COLUMN IF NOT EXISTS job_id uuid REFERENCES public.jobs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS status text,
  ADD COLUMN IF NOT EXISTS accuracy real;
CREATE INDEX IF NOT EXISTS staff_locations_org_user_time_idx ON public.staff_locations (org_id, user_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS staff_locations_job_idx ON public.staff_locations (job_id);

CREATE POLICY "staff read own location" ON public.staff_locations FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.staff_live_positions()
RETURNS TABLE(user_id uuid, full_name text, color text, lat double precision, lng double precision, recorded_at timestamptz, status text, job_id uuid, job_no integer, job_title text)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT DISTINCT ON (l.user_id) l.user_id, p.full_name, p.color, l.lat, l.lng, l.recorded_at, l.status, l.job_id, j.job_no, j.title
  FROM staff_locations l JOIN profiles p ON p.id = l.user_id LEFT JOIN jobs j ON j.id = l.job_id
  WHERE l.recorded_at > now() - interval '12 hours'
  ORDER BY l.user_id, l.recorded_at DESC
$$;
REVOKE EXECUTE ON FUNCTION public.staff_live_positions() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.staff_live_positions() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.purge_old_locations() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer; BEGIN
  DELETE FROM staff_locations WHERE recorded_at < now() - interval '30 days';
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.purge_old_locations() FROM public, anon, authenticated;
SELECT cron.schedule('purge-old-locations', '15 18 * * *', 'SELECT public.purge_old_locations();');

CREATE OR REPLACE FUNCTION public.log_job_changes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE who text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO activity_log(org_id, job_id, user_id, message) VALUES (NEW.org_id, NEW.id, auth.uid(), 'Job created');
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO activity_log(org_id, job_id, user_id, message) VALUES (NEW.org_id, NEW.id, auth.uid(), 'Status: ' || initcap(replace(OLD.status::text,'_',' ')) || ' → ' || initcap(replace(NEW.status::text,'_',' ')));
  END IF;
  IF NEW.scheduled_start IS DISTINCT FROM OLD.scheduled_start THEN
    INSERT INTO activity_log(org_id, job_id, user_id, message) VALUES (NEW.org_id, NEW.id, auth.uid(),
      CASE WHEN NEW.scheduled_start IS NULL THEN 'Unscheduled'
           WHEN OLD.scheduled_start IS NULL THEN 'Scheduled for ' || to_char(NEW.scheduled_start AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon HH12:MI am')
           ELSE 'Rescheduled to ' || to_char(NEW.scheduled_start AT TIME ZONE 'Australia/Sydney', 'Dy DD Mon HH12:MI am') END);
  END IF;
  IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to THEN
    SELECT full_name INTO who FROM profiles WHERE id = NEW.assigned_to;
    INSERT INTO activity_log(org_id, job_id, user_id, message) VALUES (NEW.org_id, NEW.id, auth.uid(), CASE WHEN NEW.assigned_to IS NULL THEN 'Unassigned' ELSE 'Assigned to ' || coalesce(who, 'staff member') END);
  END IF;
  IF NEW.archived IS DISTINCT FROM OLD.archived THEN
    INSERT INTO activity_log(org_id, job_id, user_id, message) VALUES (NEW.org_id, NEW.id, auth.uid(), CASE WHEN NEW.archived THEN 'Archived' ELSE 'Restored from archive' END);
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.log_job_changes() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS zz_log_job_changes ON public.jobs;
CREATE TRIGGER zz_log_job_changes AFTER INSERT OR UPDATE ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.log_job_changes();

CREATE OR REPLACE FUNCTION public.job_diary(_job uuid, _limit integer DEFAULT 300)
 RETURNS TABLE(kind text, ref_id uuid, at timestamp with time zone, user_id uuid, title text, body text, path text, meta jsonb)
 LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
  SELECT d.* FROM (
    SELECT 'note'::text AS kind, n.id AS ref_id, n.created_at AS at, n.author_id AS user_id, 'Note'::text AS title, n.body AS body, NULL::text AS path, jsonb_build_object('mentions', n.mentions) AS meta FROM job_notes n WHERE n.job_id = _job
    UNION ALL SELECT 'photo', p.id, p.created_at, p.uploaded_by, coalesce(initcap(p.tag), 'Photo'), NULL, p.path, '{}'::jsonb FROM job_photos p WHERE p.job_id = _job
    UNION ALL SELECT 'voice', v.id, v.created_at, v.user_id, 'Voice memo', v.transcript, v.path, '{}'::jsonb FROM voice_memos v WHERE v.job_id = _job
    UNION ALL SELECT 'message', m.id, m.created_at, NULL, initcap(m.channel) || ' to ' || coalesce(m.to_addr,''), m.body, NULL, jsonb_build_object('status', m.status) FROM message_log m WHERE m.job_id = _job
    UNION ALL SELECT 'call', c.id, c.created_at, c.user_id, initcap(coalesce(c.direction,'')) || ' call ' || coalesce(c.phone,''), c.notes, c.recording_url, jsonb_build_object('duration_s', c.duration_s) FROM call_logs c WHERE c.job_id = _job
    UNION ALL SELECT 'activity', a.id, a.created_at, a.user_id, a.message, NULL, NULL, '{}'::jsonb FROM activity_log a WHERE a.job_id = _job
    UNION ALL SELECT 'time', t.id, t.started_at, t.user_id, CASE WHEN t.ended_at IS NULL THEN 'Checked in (on site now)' ELSE 'Checked in / out' END, NULL, NULL, jsonb_build_object('minutes', round(extract(epoch FROM (coalesce(t.ended_at, now()) - t.started_at))/60)) FROM job_time_entries t WHERE t.job_id = _job
    UNION ALL SELECT 'form', f.id, f.created_at, f.created_by, 'Chemical: ' || f.product, concat_ws(' · ', f.target_pest, f.rate, f.area), NULL, '{}'::jsonb FROM chemical_applications f WHERE f.job_id = _job
    UNION ALL SELECT 'weather', w.id, w.captured_at, w.captured_by, 'Weather captured', concat(w.temp_c, '°C · wind ', w.wind_kmh, ' km/h · humidity ', w.humidity, '%'), NULL, jsonb_build_object('wind_kmh', w.wind_kmh) FROM weather_snapshots w WHERE w.job_id = _job
    UNION ALL SELECT 'form', jf.id, coalesce(jf.completed_at, jf.created_at), NULL, CASE WHEN jf.completed_at IS NULL THEN 'Form added: ' ELSE 'Form completed: ' END || coalesce(fm.name, 'Form'), NULL, NULL, '{}'::jsonb FROM job_forms jf LEFT JOIN forms fm ON fm.id = jf.form_id WHERE jf.job_id = _job
    UNION ALL SELECT 'signature', s.id, s.created_at, s.user_id, 'Signed off by ' || coalesce(s.signer_name, 'client') || ' (' || replace(s.kind, '_', ' ') || ')', NULL, s.signature_path, '{}'::jsonb FROM signoffs s WHERE s.job_id = _job
    UNION ALL SELECT 'safety', sc.id, sc.created_at, sc.user_id, upper(sc.kind) || ' safety check completed', sc.controls, NULL, '{}'::jsonb FROM safety_checks sc WHERE sc.job_id = _job
    UNION ALL SELECT 'material', jm.id, jm.created_at, jm.added_by, 'Added: ' || jm.description, concat(jm.qty, ' × $', jm.unit_price), NULL, '{}'::jsonb FROM job_materials jm WHERE jm.job_id = _job
    UNION ALL SELECT 'quote', q.id, q.created_at, NULL, 'Quote #' || q.quote_no || ' created', q.title, NULL, jsonb_build_object('quote_id', q.id) FROM quotes q WHERE q.job_id = _job
    UNION ALL SELECT 'quote', q.id, q.viewed_at, NULL, 'Quote #' || q.quote_no || ' viewed by customer', NULL, NULL, jsonb_build_object('quote_id', q.id) FROM quotes q WHERE q.job_id = _job AND q.viewed_at IS NOT NULL
    UNION ALL SELECT 'quote', qm.id, qm.created_at, qm.author_id, CASE WHEN qm.direction = 'in' THEN 'Customer message on quote' ELSE 'Reply on quote' END, qm.body, NULL, jsonb_build_object('channel', qm.channel) FROM quote_messages qm JOIN quotes q ON q.id = qm.quote_id WHERE q.job_id = _job
    UNION ALL SELECT 'invoice', i.id, i.created_at, NULL, 'Invoice #' || i.invoice_no || ' created', NULL, NULL, jsonb_build_object('invoice_id', i.id) FROM invoices i WHERE i.job_id = _job
    UNION ALL SELECT 'payment', pa.id, pa.created_at, NULL, 'Payment $' || to_char(pa.amount, 'FM999G999G990D00') || ' (' || coalesce(pa.method, 'other') || ')', pa.reference, NULL, jsonb_build_object('invoice_id', pa.invoice_id) FROM payments pa JOIN invoices i ON i.id = pa.invoice_id WHERE i.job_id = _job
  ) d ORDER BY d.at DESC LIMIT _limit
$function$;