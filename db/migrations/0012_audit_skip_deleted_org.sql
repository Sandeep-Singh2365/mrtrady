CREATE OR REPLACE FUNCTION public.audit_row() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o uuid := (to_jsonb(coalesce(NEW, OLD))->>'org_id')::uuid;
BEGIN
  -- When a whole business is being deleted its rows cascade away; nothing to log then.
  IF o IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = o) THEN RETURN COALESCE(NEW, OLD); END IF;
  INSERT INTO public.audit_log (user_id, action, entity, entity_id, org_id)
  VALUES (auth.uid(), lower(TG_OP), TG_TABLE_NAME, CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END, o);
  RETURN COALESCE(NEW, OLD);
END $$;