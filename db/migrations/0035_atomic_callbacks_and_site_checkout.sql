CREATE OR REPLACE FUNCTION public.log_job_callback(_job uuid)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE src record; nid uuid; covered boolean;
BEGIN
  PERFORM public.require_permission('create_jobs');
  SELECT * INTO src FROM public.jobs WHERE id=_job AND org_id=public.current_org_id() FOR SHARE;
  IF src.id IS NULL THEN RAISE EXCEPTION 'Job not found'; END IF;
  covered:=src.warranty_until IS NOT NULL AND src.warranty_until>=current_date;
  INSERT INTO public.jobs(client_id,site_id,title,callback_of,status,badges,division_id,project_id,tags)
  VALUES(src.client_id,src.site_id,'Callback: ' || src.title,src.id,'work_order',CASE WHEN covered THEN ARRAY['Callback','Warranty'] ELSE ARRAY['Callback'] END,src.division_id,src.project_id,src.tags) RETURNING id INTO nid;
  INSERT INTO public.activity_log(job_id,user_id,message) VALUES(src.id,auth.uid(),'Callback logged as job #' || (SELECT job_no FROM public.jobs WHERE id=nid));
  RETURN nid;
END $$;
CREATE OR REPLACE FUNCTION public.checkout_job(_entry uuid)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
DECLARE e record;
BEGIN
  SELECT * INTO e FROM public.job_time_entries WHERE id=_entry AND org_id=public.current_org_id() FOR UPDATE;
  IF e.id IS NULL THEN RAISE EXCEPTION 'Timer not found'; END IF;
  IF e.user_id<>auth.uid() AND NOT public.is_office(auth.uid()) THEN RAISE EXCEPTION 'You can only stop your own timer'; END IF;
  UPDATE public.job_time_entries SET ended_at=coalesce(ended_at,now()) WHERE id=_entry;
  INSERT INTO public.activity_log(job_id,user_id,message) VALUES(e.job_id,auth.uid(),'Checked out (left site)');
END $$;
REVOKE ALL ON FUNCTION public.log_job_callback(uuid),public.checkout_job(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_job_callback(uuid),public.checkout_job(uuid) TO authenticated;