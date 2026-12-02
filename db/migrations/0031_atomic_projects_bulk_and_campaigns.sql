CREATE OR REPLACE FUNCTION public.save_project_stage(_project uuid, _stage uuid, _values jsonb)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE sid uuid;
BEGIN
  PERFORM public.require_permission('manage_projects');
  IF NOT EXISTS(SELECT 1 FROM public.projects WHERE id=_project AND org_id=public.current_org_id()) THEN RAISE EXCEPTION 'Project not found'; END IF;
  IF _stage IS NULL THEN
    INSERT INTO public.project_stages(project_id,name,cost_centre,value,budget,actual,pct_complete,start_date,end_date,sort)
    VALUES(_project,_values->>'name',nullif(_values->>'cost_centre',''),coalesce((_values->>'value')::numeric,0),coalesce((_values->>'budget')::numeric,0),coalesce((_values->>'actual')::numeric,0),coalesce((_values->>'pct_complete')::numeric,0),nullif(_values->>'start_date','')::date,nullif(_values->>'end_date','')::date,coalesce((_values->>'sort')::integer,0)) RETURNING id INTO sid;
  ELSE
    UPDATE public.project_stages SET name=coalesce(nullif(_values->>'name',''),name),cost_centre=coalesce(nullif(_values->>'cost_centre',''),cost_centre),value=coalesce((_values->>'value')::numeric,value),budget=coalesce((_values->>'budget')::numeric,budget),actual=coalesce((_values->>'actual')::numeric,actual),pct_complete=coalesce((_values->>'pct_complete')::numeric,pct_complete),start_date=coalesce(nullif(_values->>'start_date','')::date,start_date),end_date=coalesce(nullif(_values->>'end_date','')::date,end_date),sort=coalesce((_values->>'sort')::integer,sort)
    WHERE id=_stage AND project_id=_project AND org_id=public.current_org_id() RETURNING id INTO sid;
    IF sid IS NULL THEN RAISE EXCEPTION 'Project stage not found'; END IF;
  END IF;
  RETURN sid;
END $$;

CREATE OR REPLACE FUNCTION public.save_project_tasks(_project uuid, _changes jsonb)
RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE x jsonb; n integer:=0; tz text; jobid uuid;
BEGIN
  PERFORM public.require_permission('manage_projects');
  IF NOT EXISTS(SELECT 1 FROM public.projects WHERE id=_project AND org_id=public.current_org_id()) THEN RAISE EXCEPTION 'Project not found'; END IF;
  SELECT coalesce(timezone,'Australia/Sydney') INTO tz FROM public.business_settings WHERE org_id=public.current_org_id();
  FOR x IN SELECT value FROM jsonb_array_elements(coalesce(_changes,'[]'::jsonb)) LOOP
    IF (x->>'end_date')::date < (x->>'start_date')::date THEN RAISE EXCEPTION 'Task finish cannot be before its start'; END IF;
    UPDATE public.project_tasks SET start_date=(x->>'start_date')::date,end_date=(x->>'end_date')::date
    WHERE id=(x->>'id')::uuid AND project_id=_project AND org_id=public.current_org_id() RETURNING job_id INTO jobid;
    IF NOT FOUND THEN RAISE EXCEPTION 'A task no longer belongs to this project'; END IF;
    IF jobid IS NOT NULL THEN
      UPDATE public.jobs SET scheduled_start=(((x->>'start_date')::date)::timestamp + time '07:00') AT TIME ZONE coalesce(tz,'Australia/Sydney'),scheduled_end=(((x->>'end_date')::date)::timestamp + time '15:30') AT TIME ZONE coalesce(tz,'Australia/Sydney') WHERE id=jobid;
    END IF;
    n:=n+1;
  END LOOP;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.create_progress_claim(_project uuid)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE p record; gross numeric; approved numeric; cap numeric; retention numeric; previous numeric; claim numeric; cid uuid; number integer;
BEGIN
  PERFORM public.require_permission('manage_projects');
  SELECT * INTO p FROM public.projects WHERE id=_project AND org_id=public.current_org_id() FOR UPDATE;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Project not found'; END IF;
  SELECT coalesce(sum(amount),0) INTO approved FROM public.variations WHERE project_id=_project AND status='approved';
  SELECT coalesce(sum(value*least(greatest(pct_complete,0),100)/100),0)+approved INTO gross FROM public.project_stages WHERE project_id=_project;
  cap:=round((p.contract_value+approved)*p.retention_pct/100,2);
  retention:=round(least(gross*p.retention_pct/100,cap),2);
  SELECT coalesce(sum(this_claim),0),coalesce(max(claim_no),0) INTO previous,number FROM public.progress_claims WHERE project_id=_project;
  claim:=round(gross-retention-previous,2);
  INSERT INTO public.progress_claims(project_id,claim_no,gross_to_date,retention,previously_claimed,this_claim)
  VALUES(_project,number+1,round(gross,2),retention,previous,claim) RETURNING id INTO cid;
  RETURN cid;
END $$;

CREATE OR REPLACE FUNCTION public.bulk_update(_table text, _ids uuid[], _action text, _value jsonb DEFAULT '{}'::jsonb)
RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE id uuid; rowj jsonb; kind text; target text; tags text[]; n integer:=0;
BEGIN
  IF _table NOT IN ('jobs','clients','quotes','invoices') THEN RAISE EXCEPTION 'Unsupported bulk table'; END IF;
  IF _action NOT IN ('archive','unarchive','status','assign','add_tag') THEN RAISE EXCEPTION 'Unsupported bulk action'; END IF;
  IF coalesce(array_length(_ids,1),0)=0 OR coalesce(array_length(_ids,1),0)>200 THEN RAISE EXCEPTION 'Select between 1 and 200 records'; END IF;
  PERFORM public.require_permission(CASE _table WHEN 'jobs' THEN 'create_jobs' WHEN 'quotes' THEN 'edit_quotes' WHEN 'invoices' THEN 'edit_invoices' ELSE 'manage_clients' END);
  kind:=CASE _table WHEN 'jobs' THEN 'job' WHEN 'quotes' THEN 'quote' WHEN 'invoices' THEN 'invoice' ELSE NULL END;
  FOR id IN SELECT DISTINCT unnest(_ids) LOOP
    EXECUTE format('SELECT to_jsonb(t) FROM public.%I t WHERE id=$1 AND org_id=public.current_org_id() FOR UPDATE',_table) USING id INTO rowj;
    IF rowj IS NULL THEN RAISE EXCEPTION 'A selected record was not found in this business'; END IF;
    IF _action IN ('archive','unarchive') THEN
      EXECUTE format('UPDATE public.%I SET archived=$2 WHERE id=$1',_table) USING id,_action='archive';
    ELSIF _action='status' THEN
      IF kind IS NULL THEN RAISE EXCEPTION 'This record has no status'; END IF;
      target:=_value->>'status';
      IF NOT public.status_transition_ok(kind,rowj->>'status',target) THEN RAISE EXCEPTION 'A selected % cannot move from % to %',kind,rowj->>'status',target; END IF;
      EXECUTE format('UPDATE public.%I SET status=$2 WHERE id=$1',_table) USING id,target;
    ELSIF _action='assign' THEN
      IF _table<>'jobs' THEN RAISE EXCEPTION 'Only jobs can be assigned'; END IF;
      target:=nullif(_value->>'assigned_to','');
      IF target IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.organization_members WHERE org_id=public.current_org_id() AND user_id=target::uuid AND active) THEN RAISE EXCEPTION 'Assignee is not an active team member'; END IF;
      UPDATE public.jobs SET assigned_to=target::uuid WHERE jobs.id=id;
    ELSE
      SELECT coalesce(array_agg(DISTINCT lower(trim(t))),'{}'::text[]) INTO tags FROM (
        SELECT jsonb_array_elements_text(coalesce(rowj->'tags','[]'::jsonb)) AS t
        UNION SELECT jsonb_array_elements_text(coalesce(_value->'tags','[]'::jsonb)) AS t
      ) u WHERE trim(t)<>'';
      EXECUTE format('UPDATE public.%I SET tags=$2 WHERE id=$1',_table) USING id,tags;
    END IF;
    n:=n+1;
  END LOOP;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.run_campaign(_campaign uuid)
RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE c record; cutoff timestamptz; n integer;
BEGIN
  PERFORM public.require_permission('manage_campaigns');
  SELECT * INTO c FROM public.campaigns WHERE id=_campaign AND org_id=public.current_org_id() FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Campaign not found'; END IF;
  IF c.status NOT IN ('draft','scheduled','completed') THEN RAISE EXCEPTION 'This campaign cannot be sent now'; END IF;
  UPDATE public.campaigns SET status='sending' WHERE id=_campaign;
  cutoff:=CASE WHEN c.months_since IS NULL THEN NULL ELSE now()-(c.months_since || ' months')::interval END;
  INSERT INTO public.message_log(channel,client_id,to_addr,subject,body,template_key,status,dedupe_key)
  SELECT c.channel,cl.id,CASE WHEN c.channel='sms' THEN cl.phone ELSE cl.email END,c.subject,
    replace(c.body,'{{client_name}}',cl.name),'campaign','queued','campaign:' || c.id::text || ':' || cl.id::text || ':' || coalesce(c.last_run::text,'first')
  FROM public.clients cl
  WHERE cl.org_id=c.org_id AND NOT cl.marketing_opt_out
    AND (c.audience<>'tag' OR EXISTS(SELECT 1 FROM unnest(cl.tags) t WHERE lower(t)=lower(coalesce(c.tag,''))))
    AND (cutoff IS NULL OR NOT EXISTS(SELECT 1 FROM public.jobs j WHERE j.client_id=cl.id AND j.created_at>cutoff))
    AND (CASE WHEN c.channel='sms' THEN cl.phone ELSE cl.email END) IS NOT NULL
  ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
  GET DIAGNOSTICS n=ROW_COUNT;
  UPDATE public.campaigns SET status='completed',sent_count=sent_count+n,last_run=now() WHERE id=_campaign;
  RETURN n;
END $$;

REVOKE ALL ON FUNCTION public.save_project_stage(uuid,uuid,jsonb),public.save_project_tasks(uuid,jsonb),public.create_progress_claim(uuid),public.bulk_update(text,uuid[],text,jsonb),public.run_campaign(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_project_stage(uuid,uuid,jsonb),public.save_project_tasks(uuid,jsonb),public.create_progress_claim(uuid),public.bulk_update(text,uuid[],text,jsonb),public.run_campaign(uuid) TO authenticated;