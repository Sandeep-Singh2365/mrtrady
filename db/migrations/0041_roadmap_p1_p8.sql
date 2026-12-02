-- Support access: no demo bypass; expiry clears active business
CREATE OR REPLACE FUNCTION public.platform_support_access(_org uuid, _on boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE owner_id uuid; owner_email text; org_name text;
BEGIN
  IF NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Forbidden'; END IF;
  IF _on THEN
    IF NOT EXISTS (SELECT 1 FROM organizations WHERE id = _org AND support_access_until IS NOT NULL AND support_access_until > now()) THEN
      RAISE EXCEPTION 'The business owner has not allowed support access';
    END IF;
    INSERT INTO organization_members (org_id, user_id, role, support) VALUES (_org, auth.uid(), 'admin', true) ON CONFLICT (org_id, user_id) DO NOTHING;
    UPDATE profiles SET active_org_id = _org WHERE id = auth.uid();
    INSERT INTO audit_log (user_id, action, entity, entity_id, org_id) VALUES (auth.uid(), 'support_sign_in', 'organizations', _org, _org);
    SELECT m.user_id, u.email, o.name INTO owner_id, owner_email, org_name
      FROM organization_members m JOIN auth.users u ON u.id = m.user_id JOIN organizations o ON o.id = m.org_id
      WHERE m.org_id = _org AND m.role = 'owner' AND NOT m.support LIMIT 1;
    IF owner_id IS NOT NULL THEN
      INSERT INTO notifications (user_id, title, body, link, org_id) VALUES (owner_id, 'Mr Trady support opened your business', 'A support team member signed in under the access you allowed. It is recorded in your Activity log.', '/activity', _org);
      IF owner_email IS NOT NULL THEN
        INSERT INTO message_log (channel, template_key, to_addr, subject, body, status, org_id)
        VALUES ('email', 'support_access', owner_email, 'Support signed in to ' || coalesce(org_name,'your business'), 'A Mr Trady support team member signed in to your business using the support access you allowed. You can switch support access off at any time in Settings > Security.', 'queued', _org);
      END IF;
    END IF;
  ELSE
    DELETE FROM organization_members WHERE org_id = _org AND user_id = auth.uid() AND support;
    INSERT INTO audit_log (user_id, action, entity, entity_id, org_id) VALUES (auth.uid(), 'support_sign_out', 'organizations', _org, _org);
    UPDATE profiles SET active_org_id = NULL WHERE id = auth.uid() AND active_org_id = _org;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.expire_support_access()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n integer;
BEGIN
  WITH gone AS (
    DELETE FROM organization_members m USING organizations o
     WHERE m.org_id = o.id AND m.support AND (o.support_access_until IS NULL OR o.support_access_until <= now())
    RETURNING m.user_id, m.org_id)
  UPDATE profiles p SET active_org_id = NULL FROM gone g WHERE p.id = g.user_id AND p.active_org_id = g.org_id;
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.expire_support_access() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_support_access() TO service_role;
SELECT cron.schedule('support-access-expiry', '5 * * * *', 'SELECT public.expire_support_access();');

-- Billing client (bill-to account)
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS billing_client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS for_client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS clients_billing_client_idx ON public.clients(billing_client_id);
CREATE INDEX IF NOT EXISTS invoices_for_client_idx ON public.invoices(for_client_id);

CREATE OR REPLACE FUNCTION public.route_invoice_to_billing_client()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE b uuid;
BEGIN
  IF NEW.client_id IS NULL THEN RETURN NEW; END IF;
  SELECT billing_client_id INTO b FROM clients WHERE id = NEW.client_id;
  IF b IS NOT NULL AND b <> NEW.client_id THEN
    NEW.for_client_id := coalesce(NEW.for_client_id, NEW.client_id);
    NEW.client_id := b;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS invoices_bill_to ON public.invoices;
CREATE TRIGGER invoices_bill_to BEFORE INSERT ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.route_invoice_to_billing_client();

-- Booking windows with capacity
ALTER TABLE public.requests ADD COLUMN IF NOT EXISTS preferred_date date;
CREATE INDEX IF NOT EXISTS requests_booking_slot_idx ON public.requests(org_id, preferred_date, preferred_window) WHERE preferred_date IS NOT NULL;

CREATE OR REPLACE FUNCTION public.booking_window_counts(_org uuid, _from date, _to date)
RETURNS TABLE(day date, win text, n integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT preferred_date, preferred_window, count(*)::int FROM requests
   WHERE org_id = _org AND preferred_date BETWEEN _from AND _to AND preferred_window IS NOT NULL AND status <> 'declined'
   GROUP BY 1, 2
$$;
REVOKE ALL ON FUNCTION public.booking_window_counts(uuid, date, date) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_window_counts(uuid, date, date) TO service_role;

CREATE OR REPLACE FUNCTION public.book_request(_org uuid, _name text, _email text, _phone text, _address text, _description text, _date date, _window text, _start timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE cap integer; used integer; rid uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(_org::text || coalesce(_date::text,'') || coalesce(_window,''), 0));
  IF _date IS NOT NULL AND _window IS NOT NULL THEN
    SELECT greatest(coalesce(booking_capacity, 2), 1) INTO cap FROM business_settings WHERE org_id = _org;
    SELECT count(*) INTO used FROM requests WHERE org_id = _org AND preferred_date = _date AND preferred_window = _window AND status <> 'declined';
    IF used >= coalesce(cap, 2) THEN RAISE EXCEPTION 'That arrival window has just been taken — please pick another'; END IF;
  END IF;
  INSERT INTO requests (org_id, name, email, phone, address, description, preferred_time, preferred_date, preferred_window, source)
  VALUES (_org, _name, nullif(_email,''), nullif(_phone,''), nullif(_address,''), _description, _start, _date, _window, 'booking')
  RETURNING id INTO rid;
  RETURN rid;
END $$;
REVOKE ALL ON FUNCTION public.book_request(uuid, text, text, text, text, text, date, text, timestamptz) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_request(uuid, text, text, text, text, text, date, text, timestamptz) TO service_role;

-- Private evaluator demos
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS demo_expires_at timestamptz;
CREATE OR REPLACE FUNCTION public.cleanup_eval_demos()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n integer;
BEGIN
  WITH old AS (UPDATE organizations SET status = 'suspended' WHERE demo_expires_at IS NOT NULL AND demo_expires_at < now() AND status <> 'suspended' RETURNING id)
  DELETE FROM organization_members m USING old WHERE m.org_id = old.id;
  GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.cleanup_eval_demos() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_eval_demos() TO service_role;
SELECT cron.schedule('eval-demo-cleanup', '40 17 * * *', 'SELECT public.cleanup_eval_demos();');

-- Photo tags default
ALTER TABLE public.job_photos ALTER COLUMN tag SET DEFAULT 'Other';