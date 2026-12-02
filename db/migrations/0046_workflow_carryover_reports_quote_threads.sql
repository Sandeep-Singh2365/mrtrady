ALTER TABLE public.requests ADD COLUMN IF NOT EXISTS services jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS discount numeric NOT NULL DEFAULT 0;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION public.accept_quote(_quote uuid)
 RETURNS uuid LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE q record; jid uuid; site uuid; pre text; has_lines boolean;
BEGIN
  PERFORM public.require_permission('approve_quotes');
  SELECT * INTO q FROM quotes WHERE id = _quote FOR UPDATE;
  IF q.id IS NULL THEN RAISE EXCEPTION 'Quote not found'; END IF;
  jid := q.job_id;
  IF jid IS NULL THEN
    SELECT id INTO site FROM client_sites WHERE client_id = q.client_id ORDER BY created_at LIMIT 1;
    INSERT INTO jobs(client_id, site_id, title, status, division_id, customer_notes, discount_type, discount_value)
    VALUES (q.client_id, site, q.title, 'work_order', q.division_id, q.notes, 'amount', coalesce(q.discount,0)) RETURNING id INTO jid;
  ELSE
    UPDATE jobs SET status = 'work_order' WHERE id = jid AND status IN ('quote','cancelled');
    UPDATE jobs SET customer_notes = coalesce(customer_notes, q.notes),
      discount_type = CASE WHEN coalesce(discount_value,0) = 0 AND coalesce(q.discount,0) > 0 THEN 'amount' ELSE discount_type END,
      discount_value = CASE WHEN coalesce(discount_value,0) = 0 AND coalesce(q.discount,0) > 0 THEN q.discount ELSE discount_value END
    WHERE id = jid;
  END IF;
  SELECT EXISTS(SELECT 1 FROM job_materials WHERE job_id = jid) INTO has_lines;
  IF NOT has_lines THEN
    INSERT INTO job_materials(job_id, item_id, description, qty, unit_price, cost_price, added_by)
    SELECT jid, l.item_id, l.description, l.qty, l.unit_price, coalesce(i.cost_price, 0), auth.uid()
    FROM quote_lines l LEFT JOIN items i ON i.id = l.item_id
    WHERE l.quote_id = _quote
      AND (l.option_name IS NULL OR q.chosen_option IS NULL OR l.option_name = q.chosen_option)
      AND (NOT coalesce(l.optional, false) OR coalesce(l.selected, false))
    ORDER BY l.sort;
  END IF;
  UPDATE quotes SET status = 'accepted', job_id = jid, responded_at = coalesce(responded_at, now()) WHERE id = _quote;
  SELECT coalesce(quote_prefix,'') INTO pre FROM business_settings WHERE org_id = q.org_id;
  INSERT INTO activity_log(job_id, user_id, message) VALUES (jid, auth.uid(), 'Quote ' || coalesce(pre,'') || q.quote_no || ' accepted — services copied to job');
  RETURN jid;
END $function$;

CREATE OR REPLACE FUNCTION public.convert_request(_req uuid, _to text)
 RETURNS uuid LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE r record; cid uuid; site uuid; nid uuid; s record;
BEGIN
  PERFORM public.require_permission(CASE WHEN _to = 'job' THEN 'create_jobs' ELSE 'edit_quotes' END);
  SELECT * INTO r FROM requests WHERE id = _req FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF r.status = 'converted' THEN RAISE EXCEPTION 'This request was already converted.'; END IF;
  cid := r.client_id;
  IF cid IS NULL AND r.email IS NOT NULL THEN SELECT id INTO cid FROM clients WHERE email = r.email ORDER BY created_at LIMIT 1; END IF;
  IF cid IS NULL THEN
    INSERT INTO clients(name, email, phone, billing_address, lead_source) VALUES (r.name, r.email, r.phone, r.address, r.source) RETURNING id INTO cid;
    IF r.address IS NOT NULL THEN INSERT INTO client_sites(client_id, label, address) VALUES (cid, 'Main', r.address); END IF;
  END IF;
  SELECT * INTO s FROM business_settings WHERE org_id = r.org_id;
  IF _to = 'job' THEN
    SELECT id INTO site FROM client_sites WHERE client_id = cid ORDER BY created_at LIMIT 1;
    INSERT INTO jobs(client_id, site_id, title, description, status, scheduled_start, lead_source) VALUES (cid, site, left(r.description, 80), r.description, 'work_order', r.preferred_time, r.source) RETURNING id INTO nid;
    INSERT INTO job_materials(job_id, item_id, description, qty, unit_price, cost_price, added_by)
    SELECT nid, i.id, i.name, 1, i.unit_price, coalesce(i.cost_price,0), auth.uid()
    FROM jsonb_array_elements_text(coalesce(r.services,'[]'::jsonb)) x JOIN items i ON i.id = x::uuid AND i.org_id = r.org_id;
    UPDATE requests SET status = 'converted', client_id = cid, job_id = nid WHERE id = _req;
  ELSE
    INSERT INTO quotes(client_id, title, tax_rate, deposit_pct, notes) VALUES (cid, left(r.description, 80), coalesce(s.tax_rate,10), coalesce(s.default_deposit_pct,0), r.description) RETURNING id INTO nid;
    INSERT INTO quote_lines(quote_id, item_id, description, qty, unit_price, sort)
    SELECT nid, i.id, i.name, 1, i.unit_price, row_number() over ()
    FROM jsonb_array_elements_text(coalesce(r.services,'[]'::jsonb)) x JOIN items i ON i.id = x::uuid AND i.org_id = r.org_id;
    UPDATE requests SET status = 'converted', client_id = cid WHERE id = _req;
  END IF;
  RETURN nid;
END $function$;

CREATE OR REPLACE FUNCTION public.quote_from_job(_job uuid)
 RETURNS uuid LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE j record; s record; qid uuid; sub numeric;
BEGIN
  PERFORM public.require_permission('edit_quotes');
  SELECT * INTO j FROM jobs WHERE id = _job;
  IF j.id IS NULL THEN RAISE EXCEPTION 'Job not found'; END IF;
  IF j.client_id IS NULL THEN RAISE EXCEPTION 'Add a client to this job first'; END IF;
  SELECT * INTO s FROM business_settings WHERE org_id = j.org_id;
  SELECT coalesce(sum(qty*unit_price),0) INTO sub FROM job_materials WHERE job_id = _job;
  INSERT INTO quotes(client_id, job_id, title, tax_rate, deposit_pct, notes, discount, division_id)
  VALUES (j.client_id, _job, j.title, coalesce(s.tax_rate,10), coalesce(s.default_deposit_pct,0), j.customer_notes,
          public.job_discount_amount(sub, coalesce(j.discount_type,'amount'), coalesce(j.discount_value,0)), j.division_id)
  RETURNING id INTO qid;
  INSERT INTO quote_lines(quote_id, item_id, description, qty, unit_price, sort)
  SELECT qid, item_id, description, qty, unit_price, row_number() over (order by created_at) FROM job_materials WHERE job_id = _job;
  INSERT INTO activity_log(job_id, user_id, message) VALUES (_job, auth.uid(), 'Quote created from job');
  RETURN qid;
END $function$;
REVOKE EXECUTE ON FUNCTION public.quote_from_job(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.quote_from_job(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.report_summary(_from date, _to date)
 RETURNS jsonb LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
WITH inv AS (
  SELECT i.id, i.issue_date, i.job_id, i.client_id,
    greatest(coalesce((SELECT sum(l.qty*l.unit_price) FROM invoice_lines l WHERE l.invoice_id = i.id),0) - least(greatest(coalesce(i.discount,0),0), coalesce((SELECT sum(l.qty*l.unit_price) FROM invoice_lines l WHERE l.invoice_id = i.id),0)),0) AS ex
  FROM invoices i
  WHERE i.status IN ('sent','paid') AND i.issue_date BETWEEN _from AND _to AND NOT coalesce(i.archived,false)
),
jr AS (SELECT job_id, sum(ex) rev FROM inv WHERE job_id IS NOT NULL GROUP BY job_id),
costs AS (
  SELECT job_id, sum(c) c FROM (
    SELECT job_id, amount c FROM expenses WHERE job_id IN (SELECT job_id FROM jr)
    UNION ALL SELECT job_id, amount FROM bills WHERE job_id IN (SELECT job_id FROM jr)
    UNION ALL SELECT job_id, qty*cost_price FROM job_materials WHERE job_id IN (SELECT job_id FROM jr)
  ) x GROUP BY job_id
),
hrs AS (
  SELECT job_id, sum(extract(epoch FROM (coalesce(ended_at, now()) - started_at))/3600) h FROM job_time_entries WHERE job_id IN (SELECT job_id FROM jr) GROUP BY job_id
)
SELECT jsonb_build_object(
  'total', coalesce((SELECT round(sum(ex),2) FROM inv),0),
  'invoices', (SELECT count(*) FROM inv),
  'months', coalesce((SELECT jsonb_agg(jsonb_build_object('month', m, 'revenue', r) ORDER BY m) FROM (SELECT to_char(issue_date,'YYYY-MM') m, round(sum(ex),2) r FROM inv GROUP BY 1) a),'[]'),
  'by_client', coalesce((SELECT jsonb_agg(jsonb_build_object('name', n, 'revenue', r) ORDER BY r DESC) FROM (SELECT coalesce(c.name,'No client') n, round(sum(ex),2) r FROM inv LEFT JOIN clients c ON c.id = inv.client_id GROUP BY 1 ORDER BY 2 DESC LIMIT 50) a),'[]'),
  'by_staff', coalesce((SELECT jsonb_agg(jsonb_build_object('name', n, 'revenue', r) ORDER BY r DESC) FROM (SELECT coalesce(p.full_name,'Unassigned') n, round(sum(ex),2) r FROM inv JOIN jobs j ON j.id = inv.job_id LEFT JOIN profiles p ON p.id = j.assigned_to GROUP BY 1) a),'[]'),
  'by_source', coalesce((SELECT jsonb_agg(jsonb_build_object('name', n, 'revenue', r) ORDER BY r DESC) FROM (SELECT coalesce(j.lead_source, c.lead_source, 'Unknown') n, round(sum(ex),2) r FROM inv LEFT JOIN jobs j ON j.id = inv.job_id LEFT JOIN clients c ON c.id = inv.client_id GROUP BY 1) a),'[]'),
  'quotes', (SELECT jsonb_build_object('accepted', count(*) FILTER (WHERE status='accepted'), 'declined', count(*) FILTER (WHERE status='declined'), 'sent', count(*) FILTER (WHERE status='sent'), 'value_accepted', 0) FROM quotes WHERE issue_date BETWEEN _from AND _to),
  'feedback', (SELECT jsonb_build_object('count', count(*), 'avg', round(avg(rating)::numeric,1)) FROM feedback WHERE created_at::date BETWEEN _from AND _to),
  'recent_feedback', coalesce((SELECT jsonb_agg(x) FROM (SELECT f.rating, f.comment, j.job_no FROM feedback f LEFT JOIN jobs j ON j.id = f.job_id WHERE f.created_at::date BETWEEN _from AND _to ORDER BY f.created_at DESC LIMIT 4) x),'[]'),
  'staff', coalesce((SELECT jsonb_agg(x ORDER BY x.jobs DESC) FROM (
      SELECT p.full_name AS staff, count(j.id) AS jobs, count(j.id) FILTER (WHERE j.status IN ('completed','invoiced','paid')) AS completed,
        coalesce((SELECT round(sum(greatest(extract(epoch FROM (coalesce(t.clock_out, now()) - t.clock_in))/60 - coalesce(t.break_minutes,0),0))::numeric/60,1) FROM timesheets t WHERE t.user_id = p.id AND t.clock_in::date BETWEEN _from AND _to),0) AS hours,
        (SELECT round(avg(f.rating)::numeric,1) FROM feedback f JOIN jobs j2 ON j2.id = f.job_id WHERE j2.assigned_to = p.id AND f.created_at::date BETWEEN _from AND _to) AS rating
      FROM jobs j JOIN profiles p ON p.id = j.assigned_to
      WHERE coalesce(j.scheduled_start::date, j.created_at::date) BETWEEN _from AND _to
      GROUP BY p.id, p.full_name) x),'[]'),
  'profit', coalesce((SELECT jsonb_agg(x ORDER BY x.revenue DESC) FROM (
      SELECT '#' || j.job_no || ' ' || j.title AS job, round(jr.rev,2) AS revenue, round(coalesce(costs.c,0),2) AS costs, round(coalesce(hrs.h,0)::numeric,1) AS hours
      FROM jr JOIN jobs j ON j.id = jr.job_id LEFT JOIN costs ON costs.job_id = jr.job_id LEFT JOIN hrs ON hrs.job_id = jr.job_id
      ORDER BY jr.rev DESC LIMIT 100) x),'[]')
);
$function$;
REVOKE EXECUTE ON FUNCTION public.report_summary(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.report_summary(date, date) TO authenticated;

CREATE TABLE public.quote_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  quote_id uuid NOT NULL REFERENCES public.quotes(id) ON DELETE CASCADE,
  direction text NOT NULL DEFAULT 'out' CHECK (direction IN ('in','out')),
  channel text NOT NULL DEFAULT 'portal' CHECK (channel IN ('portal','email','sms','note')),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  author_id uuid,
  author_name text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX quote_messages_quote_idx ON public.quote_messages (quote_id, created_at);
CREATE INDEX quote_messages_org_idx ON public.quote_messages (org_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quote_messages TO authenticated;
GRANT ALL ON public.quote_messages TO service_role;
ALTER TABLE public.quote_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant isolation" ON public.quote_messages AS RESTRICTIVE FOR ALL TO authenticated
  USING (org_id = (SELECT public.current_org_id())) WITH CHECK (org_id = (SELECT public.current_org_id()) AND public.org_writable(org_id));
CREATE POLICY "Office full access" ON public.quote_messages FOR ALL TO authenticated
  USING ((SELECT public.is_office((SELECT auth.uid())))) WITH CHECK ((SELECT public.is_office((SELECT auth.uid()))));

CREATE TABLE public.quote_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  quote_id uuid NOT NULL REFERENCES public.quotes(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  snapshot jsonb NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quote_id, revision)
);
CREATE INDEX quote_revisions_org_idx ON public.quote_revisions (org_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quote_revisions TO authenticated;
GRANT ALL ON public.quote_revisions TO service_role;
ALTER TABLE public.quote_revisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant isolation" ON public.quote_revisions AS RESTRICTIVE FOR ALL TO authenticated
  USING (org_id = (SELECT public.current_org_id())) WITH CHECK (org_id = (SELECT public.current_org_id()) AND public.org_writable(org_id));
CREATE POLICY "Office full access" ON public.quote_revisions FOR ALL TO authenticated
  USING ((SELECT public.is_office((SELECT auth.uid())))) WITH CHECK ((SELECT public.is_office((SELECT auth.uid()))));

-- Revise & resend: snapshot current version, bump revision, back to sent.
CREATE OR REPLACE FUNCTION public.revise_quote(_quote uuid)
 RETURNS integer LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE q record; snap jsonb;
BEGIN
  PERFORM public.require_permission('edit_quotes');
  SELECT * INTO q FROM quotes WHERE id = _quote FOR UPDATE;
  IF q.id IS NULL THEN RAISE EXCEPTION 'Quote not found'; END IF;
  IF q.status = 'accepted' THEN RAISE EXCEPTION 'This quote is already accepted'; END IF;
  SELECT jsonb_build_object('quote', to_jsonb(q), 'lines', coalesce(jsonb_agg(to_jsonb(l) ORDER BY l.sort), '[]')) INTO snap FROM quote_lines l WHERE l.quote_id = _quote;
  INSERT INTO quote_revisions(org_id, quote_id, revision, snapshot, created_by) VALUES (q.org_id, _quote, q.revision, snap, auth.uid());
  UPDATE quotes SET revision = q.revision + 1, status = 'draft', responded_at = NULL, decline_reason = NULL, viewed_at = NULL WHERE id = _quote;
  IF q.job_id IS NOT NULL THEN
    INSERT INTO activity_log(job_id, user_id, message) VALUES (q.job_id, auth.uid(), 'Quote revised to version ' || (q.revision + 1));
  END IF;
  RETURN q.revision + 1;
END $function$;
REVOKE EXECUTE ON FUNCTION public.revise_quote(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.revise_quote(uuid) TO authenticated;
