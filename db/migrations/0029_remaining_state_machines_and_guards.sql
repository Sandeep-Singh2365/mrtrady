UPDATE public.subcontractor_bills SET status = 'submitted' WHERE status = 'pending';
ALTER TABLE public.service_plans ADD COLUMN status text NOT NULL DEFAULT 'active';
UPDATE public.service_plans SET status = CASE WHEN active THEN 'active' ELSE 'paused' END;
COMMENT ON COLUMN public.service_plans.active IS 'Derived from status for recurring-job compatibility; edit status instead.';
ALTER TABLE public.campaigns ADD COLUMN status text NOT NULL DEFAULT 'draft';

CREATE OR REPLACE FUNCTION public.status_transition_ok(_kind text, _from text, _to text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT _from = _to OR CASE _kind
    WHEN 'job' THEN CASE _from
      WHEN 'quote' THEN _to IN ('work_order','in_progress','completed','cancelled')
      WHEN 'work_order' THEN _to IN ('quote','in_progress','completed','invoiced','paid','cancelled')
      WHEN 'in_progress' THEN _to IN ('work_order','completed','invoiced','paid','cancelled')
      WHEN 'completed' THEN _to IN ('in_progress','work_order','invoiced','paid')
      WHEN 'invoiced' THEN _to IN ('completed','paid')
      WHEN 'paid' THEN _to IN ('invoiced','completed')
      WHEN 'cancelled' THEN _to IN ('quote','work_order') ELSE false END
    WHEN 'quote' THEN CASE _from
      WHEN 'draft' THEN _to IN ('sent','accepted','declined')
      WHEN 'sent' THEN _to IN ('draft','accepted','declined')
      WHEN 'accepted' THEN _to IN ('sent')
      WHEN 'declined' THEN _to IN ('draft','sent') ELSE false END
    WHEN 'invoice' THEN CASE _from
      WHEN 'draft' THEN _to IN ('sent','paid','void')
      WHEN 'sent' THEN _to IN ('draft','paid','void')
      WHEN 'paid' THEN _to IN ('sent')
      WHEN 'void' THEN _to IN ('draft') ELSE false END
    WHEN 'purchase_order' THEN CASE _from
      WHEN 'draft' THEN _to IN ('sent','received','cancelled')
      WHEN 'sent' THEN _to IN ('draft','received','cancelled')
      WHEN 'received' THEN _to = 'billed'
      WHEN 'billed' THEN false
      WHEN 'cancelled' THEN _to = 'draft' ELSE false END
    WHEN 'subcontractor_bill' THEN CASE _from
      WHEN 'submitted' THEN _to IN ('approved','rejected')
      WHEN 'rejected' THEN _to = 'submitted'
      WHEN 'approved' THEN _to = 'paid'
      WHEN 'paid' THEN false ELSE false END
    WHEN 'contract' THEN CASE _from
      WHEN 'draft' THEN _to IN ('sent','cancelled')
      WHEN 'sent' THEN _to IN ('draft','signed','expired','cancelled')
      WHEN 'signed' THEN _to IN ('active','expired','cancelled')
      WHEN 'active' THEN _to IN ('paused','expired','cancelled')
      WHEN 'paused' THEN _to IN ('active','expired','cancelled')
      WHEN 'expired' THEN _to = 'active'
      WHEN 'cancelled' THEN _to = 'draft' ELSE false END
    WHEN 'service_plan' THEN CASE _from
      WHEN 'active' THEN _to IN ('paused','expired','cancelled')
      WHEN 'paused' THEN _to IN ('active','expired','cancelled')
      WHEN 'expired' THEN _to = 'active'
      WHEN 'cancelled' THEN false ELSE false END
    WHEN 'campaign' THEN CASE _from
      WHEN 'draft' THEN _to IN ('scheduled','sending','cancelled')
      WHEN 'scheduled' THEN _to IN ('draft','sending','cancelled')
      WHEN 'sending' THEN _to IN ('completed','cancelled')
      WHEN 'completed' THEN _to = 'sending'
      WHEN 'cancelled' THEN _to = 'draft' ELSE false END
    ELSE false END
$$;

CREATE OR REPLACE FUNCTION public.enforce_status_transition()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE k text := CASE TG_TABLE_NAME
  WHEN 'jobs' THEN 'job' WHEN 'quotes' THEN 'quote' WHEN 'invoices' THEN 'invoice'
  WHEN 'purchase_orders' THEN 'purchase_order' WHEN 'subcontractor_bills' THEN 'subcontractor_bill'
  WHEN 'contracts' THEN 'contract' WHEN 'service_plans' THEN 'service_plan'
  WHEN 'campaigns' THEN 'campaign' ELSE TG_TABLE_NAME END;
BEGIN
  IF NOT public.status_transition_ok(k, OLD.status::text, NEW.status::text) THEN
    RAISE EXCEPTION 'A % can''t go from "%" to "%".', k, replace(OLD.status::text,'_',' '), replace(NEW.status::text,'_',' ') USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.sync_service_plan_status()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN NEW.active := NEW.status = 'active';
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN NEW.active := NEW.status = 'active';
  ELSIF NEW.active IS DISTINCT FROM OLD.active THEN NEW.status := CASE WHEN NEW.active THEN 'active' ELSE 'paused' END;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER zz_service_plan_status_sync BEFORE INSERT OR UPDATE OF active, status ON public.service_plans FOR EACH ROW EXECUTE FUNCTION public.sync_service_plan_status();
CREATE TRIGGER zz_status_transition BEFORE UPDATE OF status ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.enforce_status_transition();
CREATE TRIGGER zz_status_transition BEFORE UPDATE OF status ON public.subcontractor_bills FOR EACH ROW EXECUTE FUNCTION public.enforce_status_transition();
CREATE TRIGGER zz_status_transition BEFORE UPDATE OF status ON public.contracts FOR EACH ROW EXECUTE FUNCTION public.enforce_status_transition();
CREATE TRIGGER zz_status_transition BEFORE UPDATE OF status ON public.service_plans FOR EACH ROW EXECUTE FUNCTION public.enforce_status_transition();
CREATE TRIGGER zz_status_transition BEFORE UPDATE OF status ON public.campaigns FOR EACH ROW EXECUTE FUNCTION public.enforce_status_transition();

CREATE OR REPLACE FUNCTION public.guard_atomic_status_workflow()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE expected text := TG_TABLE_NAME || ':' || NEW.id::text;
BEGIN
  IF TG_TABLE_NAME = 'purchase_orders' AND NEW.status IN ('received','billed') AND OLD.status IS DISTINCT FROM NEW.status AND current_setting('app.atomic_workflow', true) IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'Use the complete purchase-order workflow so stock and accounting stay in step' USING ERRCODE = '23514';
  END IF;
  IF TG_TABLE_NAME = 'subcontractor_bills' AND NEW.status = 'approved' AND OLD.status IS DISTINCT FROM NEW.status AND current_setting('app.atomic_workflow', true) IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'Use the complete subcontractor-bill approval workflow' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER zz_atomic_workflow BEFORE UPDATE OF status ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.guard_atomic_status_workflow();
CREATE TRIGGER zz_atomic_workflow BEFORE UPDATE OF status ON public.subcontractor_bills FOR EACH ROW EXECUTE FUNCTION public.guard_atomic_status_workflow();

CREATE OR REPLACE FUNCTION public.guard_purchase_order_lines()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE p record; parent uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.po_id ELSE NEW.po_id END;
BEGIN
  SELECT id, org_id, status INTO p FROM public.purchase_orders WHERE id = parent;
  IF p.id IS NULL OR p.org_id IS DISTINCT FROM public.current_org_id() THEN RAISE EXCEPTION 'Purchase order not found'; END IF;
  IF p.status <> 'draft' THEN RAISE EXCEPTION 'Only draft purchase-order lines can be changed' USING ERRCODE = '23514'; END IF;
  PERFORM public.require_permission('manage_stock');
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER zz_guard_po_lines BEFORE INSERT OR DELETE OR UPDATE ON public.po_lines FOR EACH ROW EXECUTE FUNCTION public.guard_purchase_order_lines();

ALTER TABLE public.purchase_orders ADD CONSTRAINT purchase_orders_status_known CHECK (status IN ('draft','sent','received','billed','cancelled')) NOT VALID;
ALTER TABLE public.subcontractor_bills ADD CONSTRAINT subcontractor_bills_status_known CHECK (status IN ('submitted','approved','rejected','paid')) NOT VALID;
ALTER TABLE public.service_plans ADD CONSTRAINT service_plans_status_known CHECK (status IN ('active','paused','expired','cancelled')) NOT VALID;
ALTER TABLE public.contracts ADD CONSTRAINT contracts_status_known CHECK (status IN ('draft','sent','signed','active','paused','expired','cancelled')) NOT VALID;
ALTER TABLE public.campaigns ADD CONSTRAINT campaigns_status_known CHECK (status IN ('draft','scheduled','sending','completed','cancelled')) NOT VALID;
ALTER TABLE public.purchase_orders VALIDATE CONSTRAINT purchase_orders_status_known;
ALTER TABLE public.subcontractor_bills VALIDATE CONSTRAINT subcontractor_bills_status_known;
ALTER TABLE public.service_plans VALIDATE CONSTRAINT service_plans_status_known;
ALTER TABLE public.contracts VALIDATE CONSTRAINT contracts_status_known;
ALTER TABLE public.campaigns VALIDATE CONSTRAINT campaigns_status_known;
ALTER TABLE public.subcontractor_bills ADD CONSTRAINT subcontractor_bills_nonnegative CHECK (hours >= 0 AND amount >= 0) NOT VALID;
ALTER TABLE public.subcontractor_bills VALIDATE CONSTRAINT subcontractor_bills_nonnegative;
ALTER TABLE public.project_stages ADD CONSTRAINT project_stage_values_valid CHECK (value >= 0 AND budget >= 0 AND actual >= 0 AND pct_complete BETWEEN 0 AND 100 AND (start_date IS NULL OR end_date IS NULL OR end_date >= start_date)) NOT VALID;
ALTER TABLE public.project_stages VALIDATE CONSTRAINT project_stage_values_valid;

CREATE OR REPLACE FUNCTION public.validate_project_task()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.end_date < NEW.start_date THEN RAISE EXCEPTION 'Task finish cannot be before its start' USING ERRCODE='23514'; END IF;
  IF NEW.progress < 0 OR NEW.progress > 100 THEN RAISE EXCEPTION 'Task progress must be between 0 and 100' USING ERRCODE='23514'; END IF;
  IF NEW.depends_on @> ARRAY[NEW.id] THEN RAISE EXCEPTION 'A task cannot depend on itself' USING ERRCODE='23514'; END IF;
  IF EXISTS(SELECT 1 FROM public.project_tasks t WHERE t.id=ANY(NEW.depends_on) AND t.project_id<>NEW.project_id) THEN RAISE EXCEPTION 'Task dependencies must stay inside the same project' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER zz_validate_project_task BEFORE INSERT OR UPDATE ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION public.validate_project_task();