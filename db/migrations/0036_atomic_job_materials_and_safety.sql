CREATE OR REPLACE FUNCTION public.duplicate_job(_job uuid, _follow_up boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE src record; nid uuid;
BEGIN
  PERFORM public.require_permission('create_jobs');
  SELECT * INTO src FROM public.jobs WHERE id=_job AND org_id=public.current_org_id() FOR SHARE;
  IF src.id IS NULL THEN RAISE EXCEPTION 'Job not found'; END IF;
  INSERT INTO public.jobs(client_id,site_id,title,description,category,division_id,tags,assigned_to,project_id,status,callback_of,badges)
  VALUES(src.client_id,src.site_id,CASE WHEN _follow_up THEN 'Follow-up: ' || src.title ELSE src.title END,src.description,src.category,src.division_id,src.tags,src.assigned_to,src.project_id,'work_order',NULL,src.badges) RETURNING id INTO nid;
  INSERT INTO public.job_materials(job_id,description,qty,unit_price,cost_price,item_id)
  SELECT nid,description,qty,unit_price,cost_price,item_id FROM public.job_materials WHERE job_id=_job AND NOT invoiced;
  INSERT INTO public.activity_log(job_id,user_id,message) VALUES(nid,auth.uid(),CASE WHEN _follow_up THEN 'Follow-up visit for job #' || src.job_no ELSE 'Copied from job #' || src.job_no END);
  RETURN nid;
END $$;
CREATE OR REPLACE FUNCTION public.add_materials_to_invoice(_job uuid)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE iid uuid; n integer;
BEGIN
  PERFORM public.require_permission('edit_invoices');
  SELECT id INTO iid FROM public.invoices WHERE job_id=_job AND org_id=public.current_org_id() AND status IN ('draft','sent') ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF iid IS NULL THEN RAISE EXCEPTION 'Create an open invoice for this job first'; END IF;
  PERFORM id FROM public.job_materials WHERE job_id=_job AND NOT invoiced FOR UPDATE;
  INSERT INTO public.invoice_lines(invoice_id,description,qty,unit_price,item_id,sort)
  SELECT iid,description,qty,unit_price,item_id,100+row_number() OVER(ORDER BY created_at,id) FROM public.job_materials WHERE job_id=_job AND NOT invoiced;
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n=0 THEN RAISE EXCEPTION 'No uninvoiced materials to add'; END IF;
  UPDATE public.job_materials SET invoiced=true WHERE job_id=_job AND NOT invoiced;
  RETURN iid;
END $$;
CREATE OR REPLACE FUNCTION public.save_safety_check(_job uuid, _kind text, _answers jsonb, _controls text)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE sid uuid;
BEGIN
  IF _kind NOT IN ('take5','jsa','swms') THEN RAISE EXCEPTION 'Unknown safety check'; END IF;
  INSERT INTO public.safety_checks(job_id,user_id,kind,answers,controls) VALUES(_job,auth.uid(),_kind,_answers,nullif(_controls,'')) RETURNING id INTO sid;
  INSERT INTO public.activity_log(job_id,user_id,message) VALUES(_job,auth.uid(),upper(_kind) || ' safety check completed');
  RETURN sid;
END $$;
CREATE OR REPLACE FUNCTION public.save_signoff(_job uuid, _kind text, _terms text, _signer text, _path text)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE sid uuid;
BEGIN
  IF _kind NOT IN ('pre_start','waiver','variation') THEN RAISE EXCEPTION 'Unknown sign-off'; END IF;
  INSERT INTO public.signoffs(job_id,kind,terms,signer_name,signature_path) VALUES(_job,_kind,_terms,_signer,_path) RETURNING id INTO sid;
  INSERT INTO public.activity_log(job_id,user_id,message) VALUES(_job,auth.uid(),'Client sign-off (' || replace(_kind,'_',' ') || ') by ' || _signer);
  RETURN sid;
END $$;
REVOKE ALL ON FUNCTION public.add_materials_to_invoice(uuid),public.save_safety_check(uuid,text,jsonb,text),public.save_signoff(uuid,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_materials_to_invoice(uuid),public.save_safety_check(uuid,text,jsonb,text),public.save_signoff(uuid,text,text,text,text) TO authenticated;