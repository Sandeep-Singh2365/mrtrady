CREATE OR REPLACE FUNCTION public.create_job_with_services(_job jsonb, _lines jsonb, _internal_note text DEFAULT NULL::text)
 RETURNS uuid LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE jid uuid; l jsonb; i int := 0; f text;
BEGIN
  INSERT INTO jobs(client_id, site_id, title, description, status, assigned_to, scheduled_start, scheduled_end,
    discount_type, discount_value, deposit_amount, deposit_method, customer_notes, created_by, tags, category)
  VALUES (
    nullif(_job->>'client_id','')::uuid, nullif(_job->>'site_id','')::uuid, _job->>'title', nullif(_job->>'description',''),
    coalesce(nullif(_job->>'status',''),'work_order')::job_status, nullif(_job->>'assigned_to','')::uuid,
    nullif(_job->>'scheduled_start','')::timestamptz, nullif(_job->>'scheduled_end','')::timestamptz,
    coalesce(nullif(_job->>'discount_type',''),'amount'), coalesce(nullif(_job->>'discount_value','')::numeric,0),
    coalesce(nullif(_job->>'deposit_amount','')::numeric,0), nullif(_job->>'deposit_method',''), nullif(_job->>'customer_notes',''), auth.uid(),
    coalesce(ARRAY(SELECT jsonb_array_elements_text(coalesce(_job->'tags','[]'::jsonb))), '{}'), nullif(_job->>'category',''))
  RETURNING id INTO jid;
  FOR l IN SELECT * FROM jsonb_array_elements(coalesce(_lines,'[]'::jsonb)) LOOP
    i := i + 1;
    IF coalesce(trim(l->>'description'),'') = '' THEN CONTINUE; END IF;
    INSERT INTO job_materials(job_id, item_id, description, qty, unit_price, cost_price, added_by, created_at)
    VALUES (jid, nullif(l->>'item_id','')::uuid, l->>'description', coalesce(nullif(l->>'qty','')::numeric,1),
      coalesce(nullif(l->>'unit_price','')::numeric,0), coalesce(nullif(l->>'cost_price','')::numeric,0), auth.uid(), now() + make_interval(secs => i * 0.001));
  END LOOP;
  FOR f IN SELECT jsonb_array_elements_text(coalesce(_job->'form_ids','[]'::jsonb)) LOOP
    INSERT INTO job_forms(job_id, form_id) SELECT jid, id FROM forms WHERE id = f::uuid;
  END LOOP;
  IF coalesce(trim(_internal_note),'') <> '' THEN
    INSERT INTO job_notes(job_id, author_id, body, visibility) VALUES (jid, auth.uid(), trim(_internal_note), 'internal');
  END IF;
  INSERT INTO activity_log(job_id, user_id, message) VALUES (jid, auth.uid(), 'Job created');
  RETURN jid;
END $function$;