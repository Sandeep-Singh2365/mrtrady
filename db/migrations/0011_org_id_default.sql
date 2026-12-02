DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'org_id'
    AND table_name NOT IN ('organization_members','invitations','subscriptions')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN org_id SET DEFAULT public.current_org_id()', t);
  END LOOP;
END $$;