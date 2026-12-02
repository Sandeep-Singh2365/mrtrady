CREATE TABLE public.site_diagrams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  job_id uuid REFERENCES public.jobs(id) ON DELETE CASCADE,
  site_id uuid REFERENCES public.client_sites(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Site diagram',
  data jsonb NOT NULL DEFAULT '{"shapes":[],"scale":0.1}',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.divisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  abn text,
  logo_url text,
  brand_color text,
  email text,
  phone text,
  quote_prefix text,
  invoice_prefix text,
  payment_details text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.integration_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL DEFAULT public.current_org_id() REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('xero','myob','quickbooks','stripe','square')),
  status text NOT NULL DEFAULT 'requested',
  last_sync_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, provider)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_diagrams, public.divisions, public.integration_connections TO authenticated;
GRANT ALL ON public.site_diagrams, public.divisions, public.integration_connections TO service_role;
ALTER TABLE public.site_diagrams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.divisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Tenant isolation" ON public.site_diagrams AS RESTRICTIVE FOR ALL TO authenticated USING (org_id = public.current_org_id()) WITH CHECK (org_id = public.current_org_id() AND public.org_writable(org_id));
CREATE POLICY "Tenant isolation" ON public.divisions AS RESTRICTIVE FOR ALL TO authenticated USING (org_id = public.current_org_id()) WITH CHECK (org_id = public.current_org_id() AND public.org_writable(org_id));
CREATE POLICY "Tenant isolation" ON public.integration_connections AS RESTRICTIVE FOR ALL TO authenticated USING (org_id = public.current_org_id()) WITH CHECK (org_id = public.current_org_id() AND public.org_writable(org_id));
CREATE POLICY "Office full access" ON public.site_diagrams FOR ALL TO authenticated USING (public.is_office(auth.uid())) WITH CHECK (public.is_office(auth.uid()));
CREATE POLICY "Staff job diagrams" ON public.site_diagrams FOR ALL TO authenticated USING (job_id IS NOT NULL AND public.is_assigned(job_id, auth.uid())) WITH CHECK (job_id IS NOT NULL AND public.is_assigned(job_id, auth.uid()));
CREATE POLICY "Office full access" ON public.divisions FOR ALL TO authenticated USING (public.is_office(auth.uid())) WITH CHECK (public.is_office(auth.uid()));
CREATE POLICY "Staff read divisions" ON public.divisions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage integrations" ON public.integration_connections FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER aa_set_org_id BEFORE INSERT ON public.site_diagrams FOR EACH ROW EXECUTE FUNCTION public.set_org_id();
CREATE TRIGGER aa_set_org_id BEFORE INSERT ON public.divisions FOR EACH ROW EXECUTE FUNCTION public.set_org_id();

ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS division_id uuid REFERENCES public.divisions(id) ON DELETE SET NULL;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS division_id uuid REFERENCES public.divisions(id) ON DELETE SET NULL;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS division_id uuid REFERENCES public.divisions(id) ON DELETE SET NULL;
ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS abn text;

-- Owner's cross-business summary (only businesses where the caller is owner/admin)
CREATE OR REPLACE FUNCTION public.my_business_summary()
RETURNS TABLE (org_id uuid, name text, role text, jobs_open integer, invoiced_month numeric, paid_month numeric, outstanding numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT o.id, o.name, m.role,
    (SELECT count(*)::int FROM jobs j WHERE j.org_id = o.id AND j.status IN ('quote','work_order','in_progress')),
    coalesce((SELECT sum(l.qty * l.unit_price * (1 + i.tax_rate/100)) FROM invoices i JOIN invoice_lines l ON l.invoice_id = i.id WHERE i.org_id = o.id AND i.status <> 'void' AND i.issue_date >= date_trunc('month', current_date)), 0),
    coalesce((SELECT sum(p.amount) FROM payments p WHERE p.org_id = o.id AND p.paid_at >= date_trunc('month', current_date)), 0),
    coalesce((SELECT sum(l.qty * l.unit_price * (1 + i.tax_rate/100)) FROM invoices i JOIN invoice_lines l ON l.invoice_id = i.id WHERE i.org_id = o.id AND i.status = 'sent'), 0)
      - coalesce((SELECT sum(p.amount) FROM payments p JOIN invoices i ON i.id = p.invoice_id WHERE i.org_id = o.id AND i.status = 'sent'), 0)
  FROM organization_members m JOIN organizations o ON o.id = m.org_id
  WHERE m.user_id = auth.uid() AND m.active AND m.role IN ('owner','admin') AND NOT m.support
  ORDER BY o.name
$$;
REVOKE EXECUTE ON FUNCTION public.my_business_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_business_summary() TO authenticated;