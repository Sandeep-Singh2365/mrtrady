CREATE OR REPLACE FUNCTION public.clone_custom_role(_source uuid, _name text, _base text)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE src record; rid uuid;
BEGIN
  PERFORM public.require_permission('manage_staff');
  IF _source IS NOT NULL THEN SELECT * INTO src FROM public.custom_roles WHERE id=_source AND org_id=public.current_org_id(); IF src.id IS NULL THEN RAISE EXCEPTION 'Role not found'; END IF; END IF;
  IF _base NOT IN ('staff','office') THEN RAISE EXCEPTION 'Invalid base role'; END IF;
  INSERT INTO public.custom_roles(name,base_role) VALUES(_name,coalesce(src.base_role,_base)) RETURNING id INTO rid;
  IF _source IS NOT NULL THEN INSERT INTO public.role_permissions(role,perm,allowed) SELECT 'custom:' || rid::text,perm,allowed FROM public.role_permissions WHERE role='custom:' || _source::text AND org_id=public.current_org_id(); END IF;
  RETURN rid;
END $$;
CREATE OR REPLACE FUNCTION public.delete_custom_role(_role uuid)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  PERFORM public.require_permission('manage_staff');
  DELETE FROM public.role_permissions WHERE role='custom:' || _role::text AND org_id=public.current_org_id();
  DELETE FROM public.custom_roles WHERE id=_role AND org_id=public.current_org_id();
  IF NOT FOUND THEN RAISE EXCEPTION 'Role not found'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.set_default_plan(_plan text)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Platform administrator required'; END IF;
  UPDATE public.plans SET is_default=false WHERE is_default;
  UPDATE public.plans SET is_default=true WHERE id=_plan;
  IF NOT FOUND THEN RAISE EXCEPTION 'Plan not found'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.duplicate_job(_job uuid, _follow_up boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE src record; nid uuid;
BEGIN
  PERFORM public.require_permission('create_jobs');
  SELECT * INTO src FROM public.jobs WHERE id=_job AND org_id=public.current_org_id() FOR SHARE;
  IF src.id IS NULL THEN RAISE EXCEPTION 'Job not found'; END IF;
  INSERT INTO public.jobs(client_id,site_id,title,description,category,division_id,tags,assigned_to,project_id,status,callback_of)
  VALUES(src.client_id,src.site_id,CASE WHEN _follow_up THEN 'Follow-up: ' || src.title ELSE src.title END,src.description,src.category,src.division_id,src.tags,src.assigned_to,src.project_id,'work_order',NULL) RETURNING id INTO nid;
  INSERT INTO public.activity_log(job_id,user_id,message) VALUES(nid,auth.uid(),CASE WHEN _follow_up THEN 'Follow-up visit for job #' || src.job_no ELSE 'Copied from job #' || src.job_no END);
  RETURN nid;
END $$;
REVOKE ALL ON FUNCTION public.clone_custom_role(uuid,text,text),public.delete_custom_role(uuid),public.set_default_plan(text),public.duplicate_job(uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.clone_custom_role(uuid,text,text),public.delete_custom_role(uuid),public.set_default_plan(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.duplicate_job(uuid,boolean) TO authenticated;