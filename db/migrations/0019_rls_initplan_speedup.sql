DO $$
DECLARE p record; q text; c text; stmt text;
  FUNCTION_PLACEHOLDERS text[][] := ARRAY[
    ['is_office(auth.uid())','@1@'],
    ['has_role(auth.uid(), ''admin''::app_role)','@2@'],
    ['is_platform_admin()','@3@'],
    ['current_org_id()','@4@'],
    ['auth.uid()','@5@']];
  EXPANSIONS text[][] := ARRAY[
    ['@1@','(SELECT is_office(auth.uid()))'],
    ['@2@','(SELECT has_role(auth.uid(), ''admin''::app_role))'],
    ['@3@','(SELECT is_platform_admin())'],
    ['@4@','(SELECT current_org_id())'],
    ['@5@','(SELECT auth.uid())']];
  i int;
BEGIN
  FOR p IN SELECT schemaname, tablename, policyname, qual, with_check FROM pg_policies WHERE schemaname='public' LOOP
    q := p.qual; c := p.with_check;
    IF coalesce(q,'') ILIKE '%select%' OR coalesce(c,'') ILIKE '%select%' THEN CONTINUE; END IF;
    FOR i IN 1..5 LOOP
      q := replace(q, FUNCTION_PLACEHOLDERS[i][1], FUNCTION_PLACEHOLDERS[i][2]);
      c := replace(c, FUNCTION_PLACEHOLDERS[i][1], FUNCTION_PLACEHOLDERS[i][2]);
    END LOOP;
    FOR i IN 1..5 LOOP
      q := replace(q, EXPANSIONS[i][1], EXPANSIONS[i][2]);
      c := replace(c, EXPANSIONS[i][1], EXPANSIONS[i][2]);
    END LOOP;
    IF q IS NOT DISTINCT FROM p.qual AND c IS NOT DISTINCT FROM p.with_check THEN CONTINUE; END IF;
    stmt := format('ALTER POLICY %I ON %I.%I', p.policyname, p.schemaname, p.tablename);
    IF q IS NOT NULL THEN stmt := stmt || ' USING (' || q || ')'; END IF;
    IF c IS NOT NULL THEN stmt := stmt || ' WITH CHECK (' || c || ')'; END IF;
    EXECUTE stmt;
  END LOOP;
END $$;
CREATE INDEX IF NOT EXISTS jobs_org_created_idx ON public.jobs (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS invoices_org_idx ON public.invoices (org_id);
CREATE INDEX IF NOT EXISTS clients_org_idx ON public.clients (org_id);