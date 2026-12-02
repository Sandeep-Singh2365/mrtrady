-- ===== Shared helpers =====
CREATE OR REPLACE FUNCTION public.invoice_total(_inv uuid) RETURNS numeric
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT round((greatest(coalesce(s.sub,0) - least(greatest(coalesce(i.discount,0),0), coalesce(s.sub,0)),0) * (1 + coalesce(i.tax_rate,0)/100.0))::numeric, 2)
  FROM invoices i LEFT JOIN LATERAL (SELECT sum(qty*unit_price) sub FROM invoice_lines l WHERE l.invoice_id = i.id) s ON true
  WHERE i.id = _inv $$;

CREATE OR REPLACE FUNCTION public.invoice_settled(_inv uuid) RETURNS numeric
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT coalesce((SELECT sum(amount) FROM payments WHERE invoice_id = _inv),0) + coalesce((SELECT sum(amount) FROM credit_notes WHERE invoice_id = _inv),0) $$;

-- Server-side mirror of resolvePerm() in src/lib/permissions.ts (defaults must stay in sync).
CREATE OR REPLACE FUNCTION public.has_permission(_perm text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE m record; o boolean; r boolean; role_key text; base text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN true; END IF; -- scheduled/server contexts
  SELECT om.*, cr.base_role INTO m FROM organization_members om LEFT JOIN custom_roles cr ON cr.id = om.custom_role_id
   WHERE om.user_id = auth.uid() AND om.active AND om.org_id = current_org_id() LIMIT 1;
  IF m.user_id IS NULL THEN RETURN false; END IF;
  IF m.role IN ('owner','admin') THEN RETURN true; END IF;
  SELECT allowed INTO o FROM member_permission_overrides WHERE org_id = m.org_id AND user_id = auth.uid() AND perm = _perm LIMIT 1;
  IF o IS NOT NULL THEN RETURN o; END IF;
  role_key := CASE WHEN m.custom_role_id IS NOT NULL THEN 'custom:' || m.custom_role_id
                   WHEN m.role = 'staff' AND coalesce((SELECT subcontractor FROM profiles WHERE id = auth.uid()), false) THEN 'subcontractor'
                   ELSE m.role END;
  SELECT allowed INTO r FROM role_permissions WHERE org_id = m.org_id AND role = role_key AND perm = _perm LIMIT 1;
  IF r IS NOT NULL THEN RETURN r; END IF;
  base := CASE WHEN m.custom_role_id IS NOT NULL THEN coalesce(m.base_role,'staff') ELSE role_key END;
  IF base = 'office' THEN RETURN _perm NOT IN ('manage_staff','edit_settings','manage_integrations'); END IF;
  IF base = 'subcontractor' THEN RETURN _perm = 'complete_jobs'; END IF;
  RETURN _perm IN ('see_prices','take_payments','manage_clients','complete_jobs','see_client_contacts','create_jobs');
END $$;
REVOKE ALL ON FUNCTION public.has_permission(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_permission(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.require_permission(_perm text) RETURNS void
LANGUAGE plpgsql STABLE SET search_path = public AS $$
BEGIN IF NOT public.has_permission(_perm) THEN RAISE EXCEPTION 'You do not have permission to do this (%).', _perm USING ERRCODE = '42501'; END IF; END $$;

-- ===== State machines (mirrored in src/lib/stateMachines.ts) =====
CREATE OR REPLACE FUNCTION public.status_transition_ok(_kind text, _from text, _to text) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
  SELECT _from = _to OR CASE _kind
    WHEN 'job' THEN CASE _from
      WHEN 'quote' THEN _to IN ('work_order','in_progress','completed','cancelled')
      WHEN 'work_order' THEN _to IN ('quote','in_progress','completed','invoiced','paid','cancelled')
      WHEN 'in_progress' THEN _to IN ('work_order','completed','invoiced','paid','cancelled')
      WHEN 'completed' THEN _to IN ('in_progress','work_order','invoiced','paid')
      WHEN 'invoiced' THEN _to IN ('completed','paid')
      WHEN 'paid' THEN _to IN ('invoiced','completed')
      WHEN 'cancelled' THEN _to IN ('quote','work_order')
      ELSE false END
    WHEN 'quote' THEN CASE _from
      WHEN 'draft' THEN _to IN ('sent','accepted','declined')
      WHEN 'sent' THEN _to IN ('draft','accepted','declined')
      WHEN 'accepted' THEN _to IN ('sent')
      WHEN 'declined' THEN _to IN ('draft','sent')
      ELSE false END
    WHEN 'invoice' THEN CASE _from
      WHEN 'draft' THEN _to IN ('sent','paid','void')
      WHEN 'sent' THEN _to IN ('draft','paid','void')
      WHEN 'paid' THEN _to IN ('sent')
      WHEN 'void' THEN _to IN ('draft')
      ELSE false END
    ELSE false END $$;

CREATE OR REPLACE FUNCTION public.enforce_status_transition() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE k text := CASE TG_TABLE_NAME WHEN 'jobs' THEN 'job' WHEN 'quotes' THEN 'quote' ELSE 'invoice' END;
BEGIN
  IF NOT public.status_transition_ok(k, OLD.status::text, NEW.status::text) THEN
    RAISE EXCEPTION 'A % can''t go from "%" to "%".', k, replace(OLD.status::text,'_',' '), replace(NEW.status::text,'_',' ') USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zz_status_transition ON public.jobs;
CREATE TRIGGER zz_status_transition BEFORE UPDATE OF status ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.enforce_status_transition();
DROP TRIGGER IF EXISTS zz_status_transition ON public.quotes;
CREATE TRIGGER zz_status_transition BEFORE UPDATE OF status ON public.quotes FOR EACH ROW EXECUTE FUNCTION public.enforce_status_transition();
DROP TRIGGER IF EXISTS zz_status_transition ON public.invoices;
CREATE TRIGGER zz_status_transition BEFORE UPDATE OF status ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.enforce_status_transition();

-- ===== Aggregate invariants =====
CREATE OR REPLACE FUNCTION public.guard_locked_doc_lines() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE st text; pid uuid := coalesce(CASE WHEN TG_TABLE_NAME = 'invoice_lines' THEN (CASE WHEN TG_OP = 'DELETE' THEN OLD.invoice_id ELSE NEW.invoice_id END) END, NULL);
BEGIN
  IF TG_TABLE_NAME = 'invoice_lines' THEN
    SELECT status::text INTO st FROM invoices WHERE id = pid;
    IF st IN ('paid','void') THEN RAISE EXCEPTION 'This invoice is % — reopen it before changing lines.', st USING ERRCODE = '23514'; END IF;
  ELSE
    SELECT status::text INTO st FROM quotes WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.quote_id ELSE NEW.quote_id END;
    IF st = 'accepted' AND current_setting('app.allow_accepted_edit', true) IS DISTINCT FROM 'on' THEN
      -- option choice/selection by the client is still allowed on accepted quotes
      IF TG_OP = 'UPDATE' AND (OLD.description, OLD.qty, OLD.unit_price, OLD.option_name, OLD.optional) IS NOT DISTINCT FROM (NEW.description, NEW.qty, NEW.unit_price, NEW.option_name, NEW.optional) THEN RETURN NEW; END IF;
      RAISE EXCEPTION 'This quote has been accepted — mark it as sent again before changing lines.' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
DROP TRIGGER IF EXISTS zz_locked_lines ON public.invoice_lines;
CREATE TRIGGER zz_locked_lines BEFORE INSERT OR UPDATE OR DELETE ON public.invoice_lines FOR EACH ROW EXECUTE FUNCTION public.guard_locked_doc_lines();
DROP TRIGGER IF EXISTS zz_locked_lines ON public.quote_lines;
CREATE TRIGGER zz_locked_lines BEFORE INSERT OR UPDATE OR DELETE ON public.quote_lines FOR EACH ROW EXECUTE FUNCTION public.guard_locked_doc_lines();

CREATE OR REPLACE FUNCTION public.guard_payment() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE inv record; owing numeric;
BEGIN
  SELECT * INTO inv FROM invoices WHERE id = NEW.invoice_id FOR UPDATE;
  IF inv.id IS NULL THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  IF inv.status = 'void' THEN RAISE EXCEPTION 'Can''t take a payment on a void invoice.' USING ERRCODE = '23514'; END IF;
  IF NEW.amount <= 0 THEN RAISE EXCEPTION 'Payment must be more than zero.' USING ERRCODE = '23514'; END IF;
  owing := public.invoice_total(inv.id) - public.invoice_settled(inv.id);
  IF NEW.amount > owing + 0.01 THEN RAISE EXCEPTION 'Payment of $% is more than the $% still owing.', NEW.amount, round(greatest(owing,0),2) USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS aa_guard_payment ON public.payments;
CREATE TRIGGER aa_guard_payment BEFORE INSERT ON public.payments FOR EACH ROW EXECUTE FUNCTION public.guard_payment();

-- Paid-in-full is decided by the database for every payment source (screen, Stripe, terminals, accounting sync).
CREATE OR REPLACE FUNCTION public.settle_invoice_after_payment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv record; id_ uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.invoice_id ELSE NEW.invoice_id END;
BEGIN
  SELECT * INTO inv FROM invoices WHERE id = id_;
  IF inv.id IS NULL OR inv.status = 'void' THEN RETURN NULL; END IF;
  IF public.invoice_settled(id_) >= public.invoice_total(id_) - 0.01 AND public.invoice_total(id_) > 0 THEN
    IF inv.status <> 'paid' THEN
      UPDATE invoices SET status = 'paid', paid_at = now() WHERE id = id_;
      IF inv.job_id IS NOT NULL THEN UPDATE jobs SET status = 'paid' WHERE id = inv.job_id AND status IN ('work_order','in_progress','completed','invoiced'); END IF;
    END IF;
  ELSIF inv.status = 'paid' THEN
    UPDATE invoices SET status = 'sent', paid_at = NULL WHERE id = id_;
    IF inv.job_id IS NOT NULL THEN UPDATE jobs SET status = 'invoiced' WHERE id = inv.job_id AND status = 'paid'; END IF;
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS zz_settle_invoice ON public.payments;
CREATE TRIGGER zz_settle_invoice AFTER INSERT OR DELETE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.settle_invoice_after_payment();
DROP TRIGGER IF EXISTS zz_settle_invoice ON public.credit_notes;
CREATE TRIGGER zz_settle_invoice AFTER INSERT OR DELETE ON public.credit_notes FOR EACH ROW EXECUTE FUNCTION public.settle_invoice_after_payment();

-- ===== Atomic workflows (unit of work) =====
CREATE OR REPLACE FUNCTION public.accept_quote(_quote uuid) RETURNS uuid
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE q record; jid uuid; site uuid; pre text;
BEGIN
  PERFORM public.require_permission('approve_quotes');
  SELECT * INTO q FROM quotes WHERE id = _quote FOR UPDATE;
  IF q.id IS NULL THEN RAISE EXCEPTION 'Quote not found'; END IF;
  jid := q.job_id;
  IF jid IS NULL THEN
    SELECT id INTO site FROM client_sites WHERE client_id = q.client_id ORDER BY created_at LIMIT 1;
    INSERT INTO jobs(client_id, site_id, title, status, division_id) VALUES (q.client_id, site, q.title, 'work_order', q.division_id) RETURNING id INTO jid;
  ELSE
    UPDATE jobs SET status = 'work_order' WHERE id = jid AND status IN ('quote','cancelled');
  END IF;
  UPDATE quotes SET status = 'accepted', job_id = jid, responded_at = coalesce(responded_at, now()) WHERE id = _quote;
  SELECT coalesce(quote_prefix,'') INTO pre FROM business_settings WHERE org_id = q.org_id;
  INSERT INTO activity_log(job_id, user_id, message) VALUES (jid, auth.uid(), 'Quote ' || coalesce(pre,'') || q.quote_no || ' accepted');
  RETURN jid;
END $$;

CREATE OR REPLACE FUNCTION public.invoice_from_quote(_quote uuid, _due date) RETURNS uuid
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE q record; iid uuid; pick text;
BEGIN
  PERFORM public.require_permission('edit_invoices');
  SELECT * INTO q FROM quotes WHERE id = _quote FOR UPDATE;
  IF q.id IS NULL THEN RAISE EXCEPTION 'Quote not found'; END IF;
  SELECT CASE WHEN q.chosen_option IS NOT NULL AND EXISTS (SELECT 1 FROM quote_lines WHERE quote_id = _quote AND option_name = q.chosen_option) THEN q.chosen_option
    ELSE (SELECT option_name FROM quote_lines WHERE quote_id = _quote AND option_name IS NOT NULL ORDER BY sort, id LIMIT 1) END INTO pick;
  INSERT INTO invoices(client_id, job_id, quote_id, division_id, tax_rate, due_date) VALUES (q.client_id, q.job_id, q.id, q.division_id, q.tax_rate, _due) RETURNING id INTO iid;
  INSERT INTO invoice_lines(invoice_id, description, qty, unit_price, sort, item_id)
  SELECT iid, description, qty, unit_price, sort, item_id FROM quote_lines
   WHERE quote_id = _quote AND (option_name IS NULL OR option_name = pick) AND (NOT coalesce(optional,false) OR selected IS DISTINCT FROM false)
   ORDER BY sort, id;
  RETURN iid;
END $$;

-- Creates a draft invoice from labour time + un-invoiced materials, marks materials invoiced, moves the job on.
CREATE OR REPLACE FUNCTION public.invoice_job(_job uuid, _due date) RETURNS uuid
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE j record; iid uuid; hrs numeric; rate numeric; tax numeric; n int := 0;
BEGIN
  PERFORM public.require_permission('edit_invoices');
  SELECT * INTO j FROM jobs WHERE id = _job FOR UPDATE;
  IF j.id IS NULL THEN RAISE EXCEPTION 'Job not found'; END IF;
  SELECT coalesce(tax_rate,10) INTO tax FROM business_settings WHERE org_id = j.org_id;
  INSERT INTO invoices(client_id, job_id, division_id, tax_rate, due_date) VALUES (j.client_id, j.id, j.division_id, coalesce(tax,10), _due) RETURNING id INTO iid;
  SELECT coalesce(sum(extract(epoch FROM (coalesce(ended_at, now()) - started_at)) / 3600.0), 0) INTO hrs FROM job_time_entries WHERE job_id = _job;
  IF hrs > 0 THEN
    SELECT unit_price INTO rate FROM items WHERE kind = 'labour' ORDER BY unit_price DESC LIMIT 1;
    INSERT INTO invoice_lines(invoice_id, description, qty, unit_price, sort) VALUES (iid, 'Labour — ' || j.title, greatest(round(hrs * 4) / 4, 0.25), coalesce(rate,0), 0);
    n := 1;
  END IF;
  INSERT INTO invoice_lines(invoice_id, description, qty, unit_price, sort, item_id)
  SELECT iid, description, qty, unit_price, n + row_number() OVER (ORDER BY created_at, id), item_id FROM job_materials WHERE job_id = _job AND NOT invoiced;
  UPDATE job_materials SET invoiced = true WHERE job_id = _job AND NOT invoiced;
  UPDATE jobs SET status = 'invoiced' WHERE id = _job AND status IN ('work_order','in_progress','completed');
  INSERT INTO activity_log(job_id, user_id, message) VALUES (_job, auth.uid(), 'Invoice created');
  RETURN iid;
END $$;

CREATE OR REPLACE FUNCTION public.convert_request(_req uuid, _to text) RETURNS uuid
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE r record; cid uuid; site uuid; nid uuid; s record;
BEGIN
  PERFORM public.require_permission(CASE WHEN _to = 'job' THEN 'create_jobs' ELSE 'edit_quotes' END);
  SELECT * INTO r FROM requests WHERE id = _req FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF r.status = 'converted' THEN RAISE EXCEPTION 'This request was already converted.'; END IF;
  cid := r.client_id;
  IF cid IS NULL AND r.email IS NOT NULL THEN SELECT id INTO cid FROM clients WHERE email = r.email ORDER BY created_at LIMIT 1; END IF;
  IF cid IS NULL THEN
    INSERT INTO clients(name, email, phone, billing_address, lead_source) VALUES (r.name, r.email, r.phone, r.address, r.source) RETURNING id INTO cid;
    IF r.address IS NOT NULL THEN INSERT INTO client_sites(client_id, label, address) VALUES (cid, 'Main', r.address); END IF;
  END IF;
  IF _to = 'job' THEN
    SELECT id INTO site FROM client_sites WHERE client_id = cid ORDER BY created_at LIMIT 1;
    INSERT INTO jobs(client_id, site_id, title, description, status, scheduled_start, lead_source) VALUES (cid, site, left(r.description, 80), r.description, 'work_order', r.preferred_time, r.source) RETURNING id INTO nid;
    UPDATE requests SET status = 'converted', client_id = cid, job_id = nid WHERE id = _req;
  ELSE
    SELECT * INTO s FROM business_settings WHERE org_id = r.org_id;
    INSERT INTO quotes(client_id, title, tax_rate, deposit_pct) VALUES (cid, left(r.description, 80), coalesce(s.tax_rate,10), coalesce(s.default_deposit_pct,0)) RETURNING id INTO nid;
    UPDATE requests SET status = 'converted', client_id = cid WHERE id = _req;
  END IF;
  RETURN nid;
END $$;

CREATE OR REPLACE FUNCTION public.record_payment(_invoice uuid, _amount numeric, _method text, _reference text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE pid uuid;
BEGIN
  PERFORM public.require_permission('take_payments');
  INSERT INTO payments(invoice_id, amount, method, reference) VALUES (_invoice, round(_amount, 2), _method, nullif(_reference,'')) RETURNING id INTO pid;
  RETURN jsonb_build_object('payment_id', pid, 'status', (SELECT status FROM invoices WHERE id = _invoice), 'balance', public.invoice_total(_invoice) - public.invoice_settled(_invoice));
END $$;

-- Replace all lines of a quote/invoice/PO in one transaction.
CREATE OR REPLACE FUNCTION public.replace_doc_lines(_kind text, _doc uuid, _lines jsonb) RETURNS integer
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF _kind = 'invoice' THEN
    PERFORM public.require_permission('edit_invoices');
    DELETE FROM invoice_lines WHERE invoice_id = _doc;
    INSERT INTO invoice_lines(invoice_id, description, qty, unit_price, sort, item_id)
    SELECT _doc, x->>'description', (x->>'qty')::numeric, (x->>'unit_price')::numeric, ord::int - 1, nullif(x->>'item_id','')::uuid FROM jsonb_array_elements(_lines) WITH ORDINALITY t(x, ord);
  ELSIF _kind = 'quote' THEN
    PERFORM public.require_permission('edit_quotes');
    DELETE FROM quote_lines WHERE quote_id = _doc;
    INSERT INTO quote_lines(quote_id, description, qty, unit_price, sort, item_id, option_name, optional)
    SELECT _doc, x->>'description', (x->>'qty')::numeric, (x->>'unit_price')::numeric, ord::int - 1, nullif(x->>'item_id','')::uuid, nullif(x->>'option_name',''), coalesce((x->>'optional')::boolean,false) FROM jsonb_array_elements(_lines) WITH ORDINALITY t(x, ord);
  ELSE RAISE EXCEPTION 'Unknown document kind';
  END IF;
  GET DIAGNOSTICS n = row_count; RETURN n;
END $$;

REVOKE ALL ON FUNCTION public.accept_quote(uuid), public.invoice_from_quote(uuid, date), public.invoice_job(uuid, date), public.convert_request(uuid, text), public.record_payment(uuid, numeric, text, text), public.replace_doc_lines(text, uuid, jsonb), public.require_permission(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.accept_quote(uuid), public.invoice_from_quote(uuid, date), public.invoice_job(uuid, date), public.convert_request(uuid, text), public.record_payment(uuid, numeric, text, text), public.replace_doc_lines(text, uuid, jsonb), public.require_permission(text) TO authenticated, service_role;

-- ===== Queue locking & idempotency =====
ALTER TABLE public.message_log ADD COLUMN IF NOT EXISTS dedupe_key text;
ALTER TABLE public.message_log ADD COLUMN IF NOT EXISTS claimed_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS message_log_dedupe_key_uq ON public.message_log(dedupe_key) WHERE dedupe_key IS NOT NULL;

-- Claim a batch of outbox rows; concurrent senders never get the same row (stale claims expire after 10 min).
CREATE OR REPLACE FUNCTION public.claim_outbox(_limit int DEFAULT 50) RETURNS SETOF public.message_log
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE scope uuid;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    scope := current_org_id();
    IF scope IS NULL OR NOT public.has_permission('send_messages') THEN RAISE EXCEPTION 'Not allowed'; END IF;
  END IF;
  RETURN QUERY
  UPDATE message_log m SET claimed_at = now()
  WHERE m.id IN (
    SELECT id FROM message_log
    WHERE status IN ('queued','failed') AND attempts < 3 AND (claimed_at IS NULL OR claimed_at < now() - interval '10 minutes')
      AND (scope IS NULL OR org_id = scope)
    ORDER BY created_at LIMIT least(greatest(_limit,1),200)
    FOR UPDATE SKIP LOCKED)
  RETURNING m.*;
END $$;
REVOKE ALL ON FUNCTION public.claim_outbox(int) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.claim_outbox(int) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.queue_reminders() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s record; n integer := 0; c integer; scope uuid;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    scope := public.current_org_id();
    IF scope IS NULL OR NOT public.is_office(auth.uid()) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  END IF;
  IF NOT pg_try_advisory_xact_lock(hashtext('queue_reminders:' || coalesce(scope::text,'all'))) THEN RETURN 0; END IF;
  FOR s IN SELECT * FROM public.business_settings WHERE scope IS NULL OR org_id = scope LOOP
    IF s.remind_booking THEN
      INSERT INTO message_log(channel, template_key, to_addr, subject, body, job_id, client_id, org_id, dedupe_key)
      SELECT 'email','booking_reminder', c.email, 'Reminder: booking tomorrow', 'Hi '||c.name||', a reminder that job #'||j.job_no||' ('||j.title||') is booked for '||to_char(j.scheduled_start,'DD Mon HH12:MI AM')||'.', j.id, c.id, s.org_id,
             'booking_reminder:'||j.id||':'||current_date
      FROM jobs j JOIN clients c ON c.id = j.client_id
      WHERE j.org_id = s.org_id AND j.scheduled_start::date = current_date + 1 AND j.status IN ('work_order')
        AND NOT EXISTS (SELECT 1 FROM message_log m WHERE m.job_id = j.id AND m.template_key = 'booking_reminder' AND m.created_at::date = current_date)
      ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
      GET DIAGNOSTICS c = row_count; n := n + c;
    END IF;
    IF s.remind_overdue THEN
      INSERT INTO message_log(channel, template_key, to_addr, subject, body, invoice_id, client_id, org_id, dedupe_key)
      SELECT 'email','overdue_reminder', c.email, 'Overdue invoice '||s.invoice_prefix||i.invoice_no, 'Hi '||c.name||', invoice '||s.invoice_prefix||i.invoice_no||' is now '||(current_date-i.due_date)||' days overdue.', i.id, c.id, s.org_id,
             'overdue_reminder:'||i.id||':'||current_date
      FROM invoices i JOIN clients c ON c.id = i.client_id
      WHERE i.org_id = s.org_id AND i.status = 'sent' AND i.due_date IS NOT NULL AND (current_date - i.due_date) IN (3,7,14)
        AND NOT EXISTS (SELECT 1 FROM message_log m WHERE m.invoice_id = i.id AND m.template_key = 'overdue_reminder' AND m.created_at::date = current_date)
      ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
      GET DIAGNOSTICS c = row_count; n := n + c;
    END IF;
  END LOOP;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.queue_followups() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s record; n integer := 0; c integer; scope uuid;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    scope := public.current_org_id();
    IF scope IS NULL OR NOT public.is_office(auth.uid()) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  END IF;
  IF NOT pg_try_advisory_xact_lock(hashtext('queue_followups:' || coalesce(scope::text,'all'))) THEN RETURN 0; END IF;
  FOR s IN SELECT * FROM public.business_settings WHERE remind_quote AND (scope IS NULL OR org_id = scope) LOOP
    INSERT INTO public.message_log (channel, template_key, to_addr, subject, body, status, quote_id, client_id, org_id, dedupe_key)
    SELECT 'email', 'quote_followup', cl.email, 'Following up on quote ' || s.quote_prefix || q.quote_no, 'Hi ' || cl.name || ', just checking in on the quote we sent. Happy to answer any questions. — ' || s.name, 'queued', q.id, q.client_id, s.org_id,
           'quote_followup:'||q.id||':'||current_date
    FROM public.quotes q JOIN public.clients cl ON cl.id = q.client_id
    WHERE q.org_id = s.org_id AND q.status = 'sent' AND cl.email IS NOT NULL AND (current_date - q.issue_date) = ANY(s.followup_days)
      AND NOT EXISTS (SELECT 1 FROM public.message_log m WHERE m.quote_id = q.id AND m.template_key = 'quote_followup' AND m.created_at::date = current_date)
    ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
    GET DIAGNOSTICS c = row_count; n := n + c;
  END LOOP;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.generate_recurring_jobs() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare r record; j record; n integer := 0; dur interval; scope uuid;
begin
  if auth.uid() is not null then
    scope := public.current_org_id();
    if scope is null or not public.is_office(auth.uid()) then raise exception 'Not allowed'; end if;
  end if;
  if not pg_try_advisory_xact_lock(hashtext('generate_recurring_jobs:' || coalesce(scope::text,'all'))) then return 0; end if;
  for r in select * from recurring_rules where active and next_date <= current_date + 14 and (end_date is null or next_date <= end_date) and (scope is null or org_id = scope) for update skip locked loop
    select * into j from jobs where id = r.job_id;
    if j.id is null then continue; end if;
    dur := coalesce(j.scheduled_end - j.scheduled_start, interval '2 hours');
    insert into jobs(org_id, client_id, site_id, title, description, status, assigned_to, scheduled_start, scheduled_end, recurring_rule_id, created_by)
    values (j.org_id, j.client_id, j.site_id, j.title, j.description, 'work_order', j.assigned_to,
      (r.next_date + coalesce(j.scheduled_start::time, time '08:00')), (r.next_date + coalesce(j.scheduled_start::time, time '08:00')) + dur, r.id, j.created_by);
    update recurring_rules set next_date = case unit when 'month' then (next_date + make_interval(months => every))::date else (next_date + make_interval(weeks => every))::date end where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

CREATE OR REPLACE FUNCTION public.generate_service_plan_jobs() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p record; jid uuid; iid uuid; n integer := 0; s record; scope uuid;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    scope := public.current_org_id();
    IF scope IS NULL OR NOT public.is_office(auth.uid()) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  END IF;
  IF NOT pg_try_advisory_xact_lock(hashtext('generate_service_plan_jobs:' || coalesce(scope::text,'all'))) THEN RETURN 0; END IF;
  FOR p IN SELECT * FROM public.service_plans WHERE active AND next_visit <= current_date AND (end_date IS NULL OR next_visit <= end_date) AND (scope IS NULL OR org_id = scope) FOR UPDATE SKIP LOCKED LOOP
    SELECT * INTO s FROM public.business_settings WHERE org_id = p.org_id;
    INSERT INTO public.jobs (client_id, site_id, title, status, scheduled_start, service_plan_id, org_id)
    VALUES (p.client_id, p.site_id, p.job_title, 'work_order', (p.next_visit + time '08:00')::timestamptz, p.id, p.org_id) RETURNING id INTO jid;
    IF p.price > 0 THEN
      INSERT INTO public.invoices (client_id, job_id, tax_rate, due_date, org_id) VALUES (p.client_id, jid, coalesce(s.tax_rate,10), current_date + coalesce(s.payment_terms_days,14), p.org_id) RETURNING id INTO iid;
      INSERT INTO public.invoice_lines (invoice_id, description, qty, unit_price, sort, org_id) VALUES (iid, p.name || ' — scheduled service', 1, p.price, 0, p.org_id);
    END IF;
    UPDATE public.service_plans SET next_visit = CASE WHEN unit = 'week' THEN next_visit + (every * 7) ELSE (next_visit + make_interval(months => every))::date END WHERE id = p.id;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;

-- ===== Offline conflict detection =====
ALTER TABLE public.job_notes ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.job_forms ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.job_materials ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS touch_updated_at ON public.job_notes;
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON public.job_notes FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS touch_updated_at ON public.job_forms;
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON public.job_forms FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
DROP TRIGGER IF EXISTS touch_updated_at ON public.job_materials;
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON public.job_materials FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ===== Server-side aggregates =====
CREATE OR REPLACE FUNCTION public.quality_summary() RETURNS jsonb
LANGUAGE sql STABLE SET search_path = public AS $$
  WITH f AS (SELECT fb.rating, fb.comment, fb.created_at, j.job_no, coalesce(p.full_name,'Unassigned') staff
             FROM feedback fb LEFT JOIN jobs j ON j.id = fb.job_id LEFT JOIN profiles p ON p.id = j.assigned_to
             WHERE fb.org_id = current_org_id()),
  done AS (SELECT count(*) c FROM jobs WHERE org_id = current_org_id() AND callback_of IS NULL AND status IN ('completed','invoiced','paid')),
  cb AS (SELECT count(*) c FROM jobs WHERE org_id = current_org_id() AND callback_of IS NOT NULL),
  withcb AS (SELECT count(*) c FROM jobs o WHERE o.org_id = current_org_id() AND o.status IN ('completed','invoiced','paid') AND EXISTS (SELECT 1 FROM jobs k WHERE k.callback_of = o.id))
  SELECT jsonb_build_object(
    'ratings', (SELECT coalesce(jsonb_agg(rating),'[]') FROM f),
    'months', (SELECT coalesce(jsonb_agg(jsonb_build_object('m', m, 'ratings', r) ORDER BY m),'[]') FROM (SELECT to_char(date_trunc('month', created_at),'YYYY-MM') m, jsonb_agg(rating) r FROM f WHERE created_at >= date_trunc('month', now()) - interval '5 months' GROUP BY 1) x),
    'staff', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', staff, 'ratings', r)),'[]') FROM (SELECT staff, jsonb_agg(rating) r FROM f GROUP BY staff) y),
    'comments', (SELECT coalesce(jsonb_agg(jsonb_build_object('rating', rating, 'comment', comment, 'job_no', job_no)),'[]') FROM (SELECT * FROM f WHERE comment IS NOT NULL AND comment <> '' ORDER BY created_at DESC LIMIT 10) z),
    'callbacks', (SELECT c FROM cb),
    'warranty', (SELECT count(*) FROM jobs WHERE org_id = current_org_id() AND warranty_until >= current_date),
    'rate', (SELECT CASE WHEN d.c = 0 THEN 0 ELSE round(w.c::numeric * 100 / d.c, 1) END FROM done d, withcb w)
  ) $$;

CREATE OR REPLACE FUNCTION public.timesheet_week_totals(_from timestamptz, _to timestamptz, _user uuid DEFAULT NULL)
RETURNS TABLE(user_id uuid, full_name text, hours numeric, entries bigint)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT t.user_id, coalesce(p.full_name,'?'),
    round(sum(greatest(extract(epoch FROM (coalesce(t.clock_out, now()) - t.clock_in))/3600.0 - coalesce(t.break_minutes,0)/60.0, 0))::numeric, 2),
    count(*)
  FROM timesheets t LEFT JOIN profiles p ON p.id = t.user_id
  WHERE t.org_id = current_org_id() AND t.clock_in >= _from AND t.clock_in < _to AND (_user IS NULL OR t.user_id = _user)
  GROUP BY t.user_id, p.full_name ORDER BY 2 $$;

-- Latest message per SMS conversation (inbox list) without downloading history.
CREATE OR REPLACE FUNCTION public.sms_threads(_limit int DEFAULT 50)
RETURNS TABLE(client_id uuid, body text, status text, created_at timestamptz)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT client_id, body, status, created_at FROM (
    SELECT DISTINCT ON (client_id) client_id, body, status, created_at FROM message_log
    WHERE org_id = current_org_id() AND channel = 'sms' AND client_id IS NOT NULL
    ORDER BY client_id, created_at DESC) t
  ORDER BY created_at DESC LIMIT least(greatest(_limit,1),200) $$;
CREATE INDEX IF NOT EXISTS message_log_sms_client_idx ON public.message_log(org_id, client_id, created_at DESC) WHERE channel = 'sms';

REVOKE ALL ON FUNCTION public.quality_summary(), public.timesheet_week_totals(timestamptz, timestamptz, uuid), public.sms_threads(int) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.quality_summary(), public.timesheet_week_totals(timestamptz, timestamptz, uuid), public.sms_threads(int) TO authenticated, service_role;