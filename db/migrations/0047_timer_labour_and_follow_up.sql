ALTER TABLE public.job_time_entries ADD COLUMN IF NOT EXISTS billed boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.bill_job_time(_job uuid)
 RETURNS numeric LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE j record; mins numeric; inc numeric; hrs numeric; rate numeric; item uuid;
BEGIN
  SELECT * INTO j FROM jobs WHERE id = _job FOR UPDATE;
  IF j.id IS NULL THEN RAISE EXCEPTION 'Job not found'; END IF;
  IF NOT (public.is_office(auth.uid()) OR public.is_assigned(_job, auth.uid())) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  SELECT coalesce(sum(extract(epoch FROM (ended_at-started_at))/60.0),0) INTO mins FROM job_time_entries WHERE job_id=_job AND ended_at IS NOT NULL AND NOT billed;
  IF mins <= 0 THEN RETURN 0; END IF;
  SELECT greatest(coalesce(billing_increment_min,15),1) INTO inc FROM business_settings WHERE org_id=j.org_id;
  hrs := round(ceil(mins/coalesce(inc,15))*coalesce(inc,15)/60.0, 2);
  SELECT id, unit_price INTO item, rate FROM items WHERE kind='labour' AND org_id=j.org_id AND active ORDER BY unit_price DESC LIMIT 1;
  INSERT INTO job_materials(job_id, item_id, description, qty, unit_price, cost_price, added_by) VALUES (_job, item, 'Labour — ' || j.title, hrs, coalesce(rate,0), 0, auth.uid());
  UPDATE job_time_entries SET billed = true WHERE job_id=_job AND ended_at IS NOT NULL AND NOT billed;
  INSERT INTO activity_log(job_id, user_id, message) VALUES (_job, auth.uid(), hrs || ' hrs labour added from timer');
  RETURN hrs;
END $function$;
REVOKE EXECUTE ON FUNCTION public.bill_job_time(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.bill_job_time(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.invoice_job(_job uuid, _due date)
 RETURNS uuid LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE j record; iid uuid; hrs numeric; rate numeric; tax numeric; inc numeric; n int:=0; sub numeric; dep numeric;
BEGIN
  PERFORM public.require_permission('edit_invoices');
  SELECT * INTO j FROM public.jobs WHERE id=_job AND org_id=public.current_org_id() FOR UPDATE;
  IF j.id IS NULL THEN RAISE EXCEPTION 'Job not found'; END IF;
  SELECT id INTO iid FROM public.invoices WHERE job_id=_job AND status IN ('draft','sent') ORDER BY created_at DESC LIMIT 1;
  IF iid IS NOT NULL THEN RAISE EXCEPTION 'An open invoice already exists for this job'; END IF;
  SELECT coalesce(tax_rate,10), greatest(coalesce(billing_increment_min,15),1) INTO tax, inc FROM public.business_settings WHERE org_id=j.org_id;
  inc := coalesce(inc,15);
  INSERT INTO public.invoices(client_id,job_id,division_id,tax_rate,due_date,notes) VALUES(j.client_id,j.id,j.division_id,coalesce(tax,10),_due,j.customer_notes) RETURNING id INTO iid;
  SELECT coalesce(sum(extract(epoch FROM (ended_at-started_at))/60.0),0) INTO hrs FROM public.job_time_entries WHERE job_id=_job AND ended_at IS NOT NULL AND NOT billed;
  IF hrs>0 THEN
    hrs := ceil(hrs/inc)*inc/60.0;
    SELECT unit_price INTO rate FROM public.items WHERE kind='labour' AND org_id=j.org_id AND active ORDER BY unit_price DESC LIMIT 1;
    INSERT INTO public.invoice_lines(invoice_id,description,qty,unit_price,sort) VALUES(iid,'Labour — ' || j.title,round(hrs,2),coalesce(rate,0),0);
    UPDATE public.job_time_entries SET billed = true WHERE job_id=_job AND ended_at IS NOT NULL AND NOT billed;
    n:=1;
  END IF;
  INSERT INTO public.invoice_lines(invoice_id,description,qty,unit_price,sort,item_id)
  SELECT iid,description,qty,unit_price,n+row_number() OVER(ORDER BY created_at,id),item_id FROM public.job_materials WHERE job_id=_job AND NOT invoiced;
  UPDATE public.job_materials SET invoiced=true WHERE job_id=_job AND NOT invoiced;
  SELECT coalesce(sum(qty*unit_price),0) INTO sub FROM public.invoice_lines WHERE invoice_id=iid;
  IF coalesce(j.discount_value,0) > 0 THEN
    UPDATE public.invoices SET discount = public.job_discount_amount(sub, j.discount_type, j.discount_value) WHERE id=iid;
  END IF;
  UPDATE public.jobs SET status='invoiced' WHERE id=_job AND status IN ('work_order','in_progress','completed');
  dep := least(coalesce(j.deposit_amount,0), public.invoice_total(iid));
  IF dep > 0 THEN
    INSERT INTO public.payments(invoice_id, amount, method, reference) VALUES (iid, round(dep,2), coalesce(j.deposit_method,'deposit'), 'Deposit / prepaid on job');
  END IF;
  INSERT INTO public.activity_log(job_id,user_id,message) VALUES(_job,auth.uid(),'Invoice created');
  RETURN iid;
END $function$;

CREATE OR REPLACE FUNCTION public.schedule_follow_up(_job uuid, _months integer)
 RETURNS uuid LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE j record; nid uuid; at timestamptz;
BEGIN
  PERFORM public.require_permission('create_jobs');
  IF _months NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Pick between 1 and 60 months'; END IF;
  SELECT * INTO j FROM jobs WHERE id = _job;
  IF j.id IS NULL THEN RAISE EXCEPTION 'Job not found'; END IF;
  at := date_trunc('day', coalesce(j.scheduled_start, now()) + make_interval(months => _months)) + interval '8 hours';
  INSERT INTO jobs(client_id, site_id, title, description, status, scheduled_start, scheduled_end, assigned_to, division_id, category, tags, callback_of)
  VALUES (j.client_id, j.site_id, regexp_replace(j.title, '^(Service due: )?', 'Service due: '), 'Follow-up service booked from job #' || j.job_no, 'work_order', at, at + interval '2 hours', j.assigned_to, j.division_id, j.category, j.tags, NULL)
  RETURNING id INTO nid;
  INSERT INTO job_materials(job_id, item_id, description, qty, unit_price, cost_price, added_by)
  SELECT nid, item_id, description, qty, unit_price, cost_price, auth.uid() FROM job_materials WHERE job_id = _job AND description NOT ILIKE 'Labour — %';
  INSERT INTO activity_log(job_id, user_id, message) VALUES (_job, auth.uid(), 'Next service booked for ' || to_char(at, 'DD Mon YYYY'));
  RETURN nid;
END $function$;
REVOKE EXECUTE ON FUNCTION public.schedule_follow_up(uuid, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.schedule_follow_up(uuid, integer) TO authenticated;