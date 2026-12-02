ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS discount_type text NOT NULL DEFAULT 'amount',
  ADD COLUMN IF NOT EXISTS discount_value numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deposit_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deposit_method text,
  ADD COLUMN IF NOT EXISTS customer_notes text;
ALTER TABLE public.jobs ADD CONSTRAINT jobs_discount_type_chk CHECK (discount_type IN ('amount','percent'));
ALTER TABLE public.jobs ADD CONSTRAINT jobs_money_nonneg_chk CHECK (discount_value >= 0 AND deposit_amount >= 0);
ALTER TABLE public.job_notes ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'internal';
ALTER TABLE public.job_notes ADD CONSTRAINT job_notes_visibility_chk CHECK (visibility IN ('internal','customer'));
ALTER TABLE public.items
  ADD COLUMN IF NOT EXISTS is_favourite boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bookable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS duration_minutes integer;
ALTER TABLE public.business_settings ADD COLUMN IF NOT EXISTS booking_deposit_pct numeric NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.job_discount_amount(_subtotal numeric, _type text, _value numeric)
RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT round(least(greatest(CASE WHEN _type = 'percent' THEN _subtotal * least(greatest(coalesce(_value,0),0),100) / 100 ELSE coalesce(_value,0) END, 0), greatest(_subtotal,0)), 2)
$$;

CREATE OR REPLACE FUNCTION public.seed_trade_services(_org uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t text; n int;
BEGIN
  IF EXISTS (SELECT 1 FROM items WHERE org_id = _org) THEN RETURN 0; END IF;
  SELECT lower(coalesce(trade,'')) INTO t FROM organizations WHERE id = _org;
  INSERT INTO items(org_id, name, kind, unit_price, is_favourite, bookable, duration_minutes, category)
  SELECT _org, v.name, v.kind, v.price, v.fav, v.book, v.mins, v.cat FROM (VALUES
    ('Call-out fee', 'service', 95::numeric, true, true, 30, 'General'),
    ('Labour (per hour)', 'labour', 110::numeric, true, false, 60, 'General'),
    ('After-hours labour (per hour)', 'labour', 165::numeric, false, false, 60, 'General'),
    ('Quote / site inspection', 'service', 0::numeric, true, true, 45, 'General')
  ) AS v(name, kind, price, fav, book, mins, cat);
  IF t LIKE '%pest%' THEN
    INSERT INTO items(org_id, name, kind, unit_price, is_favourite, bookable, duration_minutes, category) VALUES
    (_org,'General pest treatment (home)','service',220,true,true,90,'Pest'),
    (_org,'Termite inspection (AS 3660.2)','service',295,true,true,120,'Pest'),
    (_org,'Cockroach treatment','service',180,false,true,60,'Pest'),
    (_org,'Rodent control','service',190,false,true,60,'Pest'),
    (_org,'Spider treatment','service',160,false,true,60,'Pest'),
    (_org,'Pre-purchase pest & building report','service',350,false,true,150,'Pest');
  ELSIF t LIKE '%plumb%' OR t LIKE '%gas%' THEN
    INSERT INTO items(org_id, name, kind, unit_price, is_favourite, bookable, duration_minutes, category) VALUES
    (_org,'Blocked drain clear','service',250,true,true,90,'Plumbing'),
    (_org,'Hot water system service','service',220,true,true,90,'Plumbing'),
    (_org,'Tap / mixer replacement','service',180,false,true,60,'Plumbing'),
    (_org,'Toilet repair','service',160,false,true,60,'Plumbing'),
    (_org,'CCTV drain camera inspection','service',320,false,true,90,'Plumbing');
  ELSIF t LIKE '%elec%' THEN
    INSERT INTO items(org_id, name, kind, unit_price, is_favourite, bookable, duration_minutes, category) VALUES
    (_org,'Power point install (double)','service',150,true,true,45,'Electrical'),
    (_org,'Smoke alarm compliance check','service',129,true,true,45,'Electrical'),
    (_org,'Downlight install (each)','service',85,false,false,30,'Electrical'),
    (_org,'Switchboard safety inspection','service',220,false,true,90,'Electrical'),
    (_org,'Ceiling fan install','service',190,false,true,90,'Electrical');
  ELSIF t LIKE '%clean%' THEN
    INSERT INTO items(org_id, name, kind, unit_price, is_favourite, bookable, duration_minutes, category) VALUES
    (_org,'Standard home clean','service',160,true,true,180,'Cleaning'),
    (_org,'End-of-lease clean','service',420,true,true,360,'Cleaning'),
    (_org,'Carpet steam clean (per room)','service',45,false,true,30,'Cleaning');
  ELSE
    INSERT INTO items(org_id, name, kind, unit_price, is_favourite, bookable, duration_minutes, category) VALUES
    (_org,'Minor repair / handyman (first hour)','service',120,true,true,60,'General'),
    (_org,'Maintenance service','service',180,false,true,90,'General'),
    (_org,'Materials (sundry)','material',25,false,false,null,'General');
  END IF;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.seed_trade_services(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.seed_services_on_settings() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN PERFORM public.seed_trade_services(NEW.org_id); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.seed_services_on_settings() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS zz_seed_services ON public.business_settings;
CREATE TRIGGER zz_seed_services AFTER INSERT ON public.business_settings FOR EACH ROW EXECUTE FUNCTION public.seed_services_on_settings();

SELECT public.seed_trade_services(o.id) FROM public.organizations o;
UPDATE public.items SET bookable = true WHERE kind = 'service' AND active AND NOT bookable;

CREATE OR REPLACE FUNCTION public.create_job_with_services(_job jsonb, _lines jsonb, _internal_note text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE jid uuid; l jsonb; i int := 0;
BEGIN
  INSERT INTO jobs(client_id, site_id, title, description, status, assigned_to, scheduled_start, scheduled_end,
    discount_type, discount_value, deposit_amount, deposit_method, customer_notes, created_by)
  VALUES (
    nullif(_job->>'client_id','')::uuid, nullif(_job->>'site_id','')::uuid, _job->>'title', nullif(_job->>'description',''),
    coalesce(nullif(_job->>'status',''),'work_order')::job_status, nullif(_job->>'assigned_to','')::uuid,
    nullif(_job->>'scheduled_start','')::timestamptz, nullif(_job->>'scheduled_end','')::timestamptz,
    coalesce(nullif(_job->>'discount_type',''),'amount'), coalesce(nullif(_job->>'discount_value','')::numeric,0),
    coalesce(nullif(_job->>'deposit_amount','')::numeric,0), nullif(_job->>'deposit_method',''), nullif(_job->>'customer_notes',''), auth.uid())
  RETURNING id INTO jid;
  FOR l IN SELECT * FROM jsonb_array_elements(coalesce(_lines,'[]'::jsonb)) LOOP
    i := i + 1;
    IF coalesce(trim(l->>'description'),'') = '' THEN CONTINUE; END IF;
    INSERT INTO job_materials(job_id, item_id, description, qty, unit_price, cost_price, added_by, created_at)
    VALUES (jid, nullif(l->>'item_id','')::uuid, l->>'description', coalesce(nullif(l->>'qty','')::numeric,1),
      coalesce(nullif(l->>'unit_price','')::numeric,0), coalesce(nullif(l->>'cost_price','')::numeric,0), auth.uid(), now() + make_interval(secs => i * 0.001));
  END LOOP;
  IF coalesce(trim(_internal_note),'') <> '' THEN
    INSERT INTO job_notes(job_id, author_id, body, visibility) VALUES (jid, auth.uid(), trim(_internal_note), 'internal');
  END IF;
  INSERT INTO activity_log(job_id, user_id, message) VALUES (jid, auth.uid(), 'Job created');
  RETURN jid;
END $$;
GRANT EXECUTE ON FUNCTION public.create_job_with_services(jsonb, jsonb, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.create_job_with_services(jsonb, jsonb, text) FROM anon;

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