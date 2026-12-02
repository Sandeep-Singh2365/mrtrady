CREATE TABLE public.tags (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, color text NOT NULL DEFAULT '#f97316', created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}', ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS viewed_at timestamptz;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}', ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false;
ALTER TABLE public.client_sites ADD COLUMN IF NOT EXISTS lat double precision, ADD COLUMN IF NOT EXISTS lng double precision;
ALTER TABLE public.business_settings ADD COLUMN IF NOT EXISTS brand_color text DEFAULT '#f97316', ADD COLUMN IF NOT EXISTS letterhead text, ADD COLUMN IF NOT EXISTS doc_footer text, ADD COLUMN IF NOT EXISTS payment_details text, ADD COLUMN IF NOT EXISTS show_payment_slip boolean NOT NULL DEFAULT true, ADD COLUMN IF NOT EXISTS doc_show jsonb NOT NULL DEFAULT '{"abn":true,"due_date":true,"notes":true,"line_qty":true}', ADD COLUMN IF NOT EXISTS abn text, ADD COLUMN IF NOT EXISTS require_mfa_office boolean NOT NULL DEFAULT false;
ALTER TABLE public.memberships ADD COLUMN IF NOT EXISTS stripe_customer text, ADD COLUMN IF NOT EXISTS last_billed date;
INSERT INTO public.tags (name) SELECT DISTINCT trim(t) FROM (SELECT unnest(tags) t FROM public.jobs UNION SELECT unnest(tags) FROM public.clients) x WHERE trim(t) <> '' ON CONFLICT (name) DO NOTHING;

CREATE TABLE public.client_hub_tokens (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), client_id uuid NOT NULL, token_hash text NOT NULL UNIQUE, expires_at timestamptz NOT NULL, used_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.subcontractor_bills (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL DEFAULT auth.uid(), job_id uuid, description text NOT NULL, hours numeric NOT NULL DEFAULT 0, amount numeric NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'submitted', bill_id uuid, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.contracts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), client_id uuid, job_id uuid, title text NOT NULL, body text NOT NULL DEFAULT '', token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(18),'hex'), status text NOT NULL DEFAULT 'draft', signer_name text, signature text, signed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tags, public.subcontractor_bills, public.contracts TO authenticated;
GRANT ALL ON public.tags, public.subcontractor_bills, public.contracts, public.client_hub_tokens TO service_role;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subcontractor_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_hub_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Office full access" ON public.tags FOR ALL TO authenticated USING (public.is_office(auth.uid())) WITH CHECK (public.is_office(auth.uid()));
CREATE POLICY "Everyone reads tags" ON public.tags FOR SELECT TO authenticated USING (true);
CREATE POLICY "Office full access" ON public.subcontractor_bills FOR ALL TO authenticated USING (public.is_office(auth.uid())) WITH CHECK (public.is_office(auth.uid()));
CREATE POLICY "Own bills read" ON public.subcontractor_bills FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Own bills insert" ON public.subcontractor_bills FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND status = 'submitted' AND (job_id IS NULL OR public.is_assigned(job_id, auth.uid())));
CREATE POLICY "Office full access" ON public.contracts FOR ALL TO authenticated USING (public.is_office(auth.uid())) WITH CHECK (public.is_office(auth.uid()));

CREATE OR REPLACE FUNCTION public.audit_row() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.audit_log (user_id, action, entity, entity_id) VALUES (auth.uid(), lower(TG_OP), TG_TABLE_NAME, CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END);
  RETURN COALESCE(NEW, OLD);
END $$;
DO $$ DECLARE t text; BEGIN
FOREACH t IN ARRAY ARRAY['jobs','quotes','invoices','payments','clients'] LOOP
  EXECUTE format('CREATE TRIGGER audit_%s AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.audit_row()', t, t);
END LOOP; END $$;

CREATE OR REPLACE FUNCTION public.job_auto_badges() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE auto text[] := ARRAY['VIP Client','Overdue 30+ days','Quote unopened 48h','Hazard on site']; b text[] := '{}';
BEGIN
  IF EXISTS (SELECT 1 FROM clients c WHERE c.id = NEW.client_id AND EXISTS (SELECT 1 FROM unnest(c.tags) t WHERE lower(t) = 'vip')) THEN b := b || 'VIP Client'; END IF;
  IF EXISTS (SELECT 1 FROM invoices i WHERE i.job_id = NEW.id AND i.status NOT IN ('paid','void') AND i.due_date <= current_date - 30) THEN b := b || 'Overdue 30+ days'; END IF;
  IF EXISTS (SELECT 1 FROM quotes q WHERE q.job_id = NEW.id AND q.status = 'sent' AND q.viewed_at IS NULL AND q.issue_date <= current_date - 2) THEN b := b || 'Quote unopened 48h'; END IF;
  IF EXISTS (SELECT 1 FROM safety_checks s WHERE s.job_id = NEW.id AND coalesce(s.answers->>'hazards','false') = 'true') THEN b := b || 'Hazard on site'; END IF;
  NEW.badges := ARRAY(SELECT x FROM unnest(coalesce(NEW.badges,'{}')) x WHERE NOT x = ANY(auto)) || b;
  RETURN NEW;
END $$;
CREATE TRIGGER jobs_auto_badges BEFORE INSERT OR UPDATE ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.job_auto_badges();
CREATE OR REPLACE FUNCTION public.refresh_auto_badges() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.jobs SET badges = badges WHERE status NOT IN ('paid','cancelled') AND NOT archived;
$$;
CREATE OR REPLACE FUNCTION public.safety_touch_job() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN UPDATE public.jobs SET badges = badges WHERE id = NEW.job_id; RETURN NEW; END $$;
CREATE TRIGGER safety_refresh_badges AFTER INSERT ON public.safety_checks FOR EACH ROW EXECUTE FUNCTION public.safety_touch_job();
SELECT cron.schedule('mr-trady-auto-badges', '7 16 * * *', $$SELECT public.refresh_auto_badges();$$);