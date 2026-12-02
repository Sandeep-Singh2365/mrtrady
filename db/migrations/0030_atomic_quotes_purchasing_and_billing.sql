CREATE OR REPLACE FUNCTION public.duplicate_quote(_quote uuid)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE q record; nid uuid;
BEGIN
  PERFORM public.require_permission('edit_quotes');
  SELECT * INTO q FROM public.quotes WHERE id=_quote AND org_id=public.current_org_id() FOR SHARE;
  IF q.id IS NULL THEN RAISE EXCEPTION 'Quote not found'; END IF;
  INSERT INTO public.quotes(client_id,title,status,valid_until,tax_rate,notes,deposit_pct,tags,division_id,custom_values)
  VALUES(q.client_id,q.title || ' (copy)','draft',q.valid_until,q.tax_rate,q.notes,q.deposit_pct,q.tags,q.division_id,q.custom_values) RETURNING id INTO nid;
  INSERT INTO public.quote_lines(quote_id,description,qty,unit_price,sort,item_id,option_name,optional,selected)
  SELECT nid,description,qty,unit_price,sort,item_id,option_name,optional,selected FROM public.quote_lines WHERE quote_id=_quote ORDER BY sort,id;
  RETURN nid;
END $$;

CREATE OR REPLACE FUNCTION public.create_purchase_order(_supplier uuid, _job uuid, _expected date, _notes text, _lines jsonb DEFAULT '[]'::jsonb)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE nid uuid;
BEGIN
  PERFORM public.require_permission('manage_stock');
  IF _supplier IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.suppliers WHERE id=_supplier AND org_id=public.current_org_id()) THEN RAISE EXCEPTION 'Supplier not found'; END IF;
  IF _job IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.jobs WHERE id=_job AND org_id=public.current_org_id()) THEN RAISE EXCEPTION 'Job not found'; END IF;
  INSERT INTO public.purchase_orders(supplier_id,job_id,expected_date,notes) VALUES(_supplier,_job,_expected,nullif(_notes,'')) RETURNING id INTO nid;
  INSERT INTO public.po_lines(po_id,item_id,description,qty,unit_cost)
  SELECT nid,nullif(x->>'item_id','')::uuid,x->>'description',(x->>'qty')::numeric,coalesce((x->>'unit_cost')::numeric,0) FROM jsonb_array_elements(coalesce(_lines,'[]'::jsonb)) x;
  RETURN nid;
END $$;

CREATE OR REPLACE FUNCTION public.receive_purchase_order(_po uuid)
RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE p record; n integer;
BEGIN
  PERFORM public.require_permission('manage_stock');
  SELECT * INTO p FROM public.purchase_orders WHERE id=_po AND org_id=public.current_org_id() FOR UPDATE;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Purchase order not found'; END IF;
  IF p.status NOT IN ('draft','sent') THEN RAISE EXCEPTION 'This purchase order has already been received or closed'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.po_lines WHERE po_id=_po) THEN RAISE EXCEPTION 'Add at least one line before receiving'; END IF;
  INSERT INTO public.stock_movements(item_id,change,reason)
  SELECT l.item_id,l.qty,'Received PO-' || p.po_no FROM public.po_lines l WHERE l.po_id=_po AND NOT l.received AND l.item_id IS NOT NULL;
  UPDATE public.po_lines SET received=true WHERE po_id=_po AND NOT received;
  GET DIAGNOSTICS n=ROW_COUNT;
  PERFORM set_config('app.atomic_workflow','purchase_orders:' || _po::text,true);
  UPDATE public.purchase_orders SET status='received' WHERE id=_po;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.bill_purchase_order(_po uuid)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE p record; bid uuid; subtotal numeric; taxrate numeric;
BEGIN
  PERFORM public.require_permission('accounting');
  SELECT * INTO p FROM public.purchase_orders WHERE id=_po AND org_id=public.current_org_id() FOR UPDATE;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Purchase order not found'; END IF;
  IF p.status='billed' AND p.bill_id IS NOT NULL THEN RETURN p.bill_id; END IF;
  IF p.status<>'received' THEN RAISE EXCEPTION 'Receive the stock before billing'; END IF;
  SELECT coalesce(sum(qty*unit_cost),0) INTO subtotal FROM public.po_lines WHERE po_id=_po;
  SELECT coalesce(tax_rate,10) INTO taxrate FROM public.business_settings WHERE org_id=p.org_id;
  INSERT INTO public.bills(supplier_id,bill_no,amount,tax,job_id,issue_date,due_date,notes)
  VALUES(p.supplier_id,'PO-' || p.po_no,subtotal,round(subtotal*coalesce(taxrate,10)/100,2),p.job_id,current_date,current_date+30,'Purchase order PO-' || p.po_no) RETURNING id INTO bid;
  PERFORM set_config('app.atomic_workflow','purchase_orders:' || _po::text,true);
  UPDATE public.purchase_orders SET status='billed',bill_id=bid WHERE id=_po;
  RETURN bid;
END $$;

CREATE OR REPLACE FUNCTION public.send_purchase_order(_po uuid)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
DECLARE p record; supplier_email text; body text;
BEGIN
  PERFORM public.require_permission('manage_stock');
  SELECT * INTO p FROM public.purchase_orders WHERE id=_po AND org_id=public.current_org_id() FOR UPDATE;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Purchase order not found'; END IF;
  IF p.status NOT IN ('draft','sent') THEN RAISE EXCEPTION 'Only an open purchase order can be sent'; END IF;
  SELECT email INTO supplier_email FROM public.suppliers WHERE id=p.supplier_id;
  SELECT string_agg(l.qty || ' x ' || l.description,E'\n' ORDER BY l.id) INTO body FROM public.po_lines l WHERE l.po_id=_po;
  IF supplier_email IS NOT NULL THEN
    INSERT INTO public.message_log(channel,template_key,to_addr,subject,body,status)
    VALUES('email','purchase_order',supplier_email,'Purchase order PO-' || p.po_no,coalesce(body,''),'queued');
  END IF;
  IF p.status='draft' THEN UPDATE public.purchase_orders SET status='sent' WHERE id=_po; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.approve_subcontractor_bill(_bill uuid)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE b record; u record; sid uuid; bid uuid;
BEGIN
  PERFORM public.require_permission('accounting');
  SELECT * INTO b FROM public.subcontractor_bills WHERE id=_bill AND org_id=public.current_org_id() FOR UPDATE;
  IF b.id IS NULL THEN RAISE EXCEPTION 'Subcontractor bill not found'; END IF;
  IF b.status='approved' AND b.bill_id IS NOT NULL THEN RETURN b.bill_id; END IF;
  IF b.status<>'submitted' THEN RAISE EXCEPTION 'Only submitted bills can be approved'; END IF;
  SELECT full_name,email INTO u FROM public.profiles WHERE id=b.user_id;
  SELECT id INTO sid FROM public.suppliers WHERE org_id=b.org_id AND name=u.full_name ORDER BY created_at,id LIMIT 1;
  IF sid IS NULL THEN INSERT INTO public.suppliers(name,email) VALUES(coalesce(nullif(u.full_name,''),'Subcontractor'),u.email) RETURNING id INTO sid; END IF;
  INSERT INTO public.bills(supplier_id,bill_no,amount,tax,job_id,notes,due_date)
  VALUES(sid,'SUB-' || left(b.id::text,6),b.amount,0,b.job_id,b.description || ' (' || b.hours || 'h)',current_date+30) RETURNING id INTO bid;
  PERFORM set_config('app.atomic_workflow','subcontractor_bills:' || _bill::text,true);
  UPDATE public.subcontractor_bills SET status='approved',bill_id=bid WHERE id=_bill;
  RETURN bid;
END $$;

CREATE OR REPLACE FUNCTION public.replace_doc_lines(_kind text, _doc uuid, _lines jsonb)
RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF _kind='invoice' THEN
    PERFORM public.require_permission('edit_invoices');
    DELETE FROM public.invoice_lines WHERE invoice_id=_doc;
    INSERT INTO public.invoice_lines(invoice_id,description,qty,unit_price,sort,item_id)
    SELECT _doc,x->>'description',(x->>'qty')::numeric,(x->>'unit_price')::numeric,ord::int-1,nullif(x->>'item_id','')::uuid FROM jsonb_array_elements(_lines) WITH ORDINALITY t(x,ord);
  ELSIF _kind='quote' THEN
    PERFORM public.require_permission('edit_quotes');
    DELETE FROM public.quote_lines WHERE quote_id=_doc;
    INSERT INTO public.quote_lines(quote_id,description,qty,unit_price,sort,item_id,option_name,optional)
    SELECT _doc,x->>'description',(x->>'qty')::numeric,(x->>'unit_price')::numeric,ord::int-1,nullif(x->>'item_id','')::uuid,nullif(x->>'option_name',''),coalesce((x->>'optional')::boolean,false) FROM jsonb_array_elements(_lines) WITH ORDINALITY t(x,ord);
  ELSIF _kind='purchase_order' THEN
    PERFORM public.require_permission('manage_stock');
    DELETE FROM public.po_lines WHERE po_id=_doc;
    INSERT INTO public.po_lines(po_id,description,qty,unit_cost,item_id)
    SELECT _doc,x->>'description',(x->>'qty')::numeric,coalesce((x->>'unit_cost')::numeric,0),nullif(x->>'item_id','')::uuid FROM jsonb_array_elements(_lines) WITH ORDINALITY t(x,ord);
  ELSE RAISE EXCEPTION 'Unknown document kind'; END IF;
  GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;

CREATE OR REPLACE FUNCTION public.invoice_job(_job uuid, _due date)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE j record; iid uuid; hrs numeric; rate numeric; tax numeric; n int:=0;
BEGIN
  PERFORM public.require_permission('edit_invoices');
  SELECT * INTO j FROM public.jobs WHERE id=_job AND org_id=public.current_org_id() FOR UPDATE;
  IF j.id IS NULL THEN RAISE EXCEPTION 'Job not found'; END IF;
  SELECT id INTO iid FROM public.invoices WHERE job_id=_job AND status IN ('draft','sent') ORDER BY created_at DESC LIMIT 1;
  IF iid IS NOT NULL THEN RAISE EXCEPTION 'An open invoice already exists for this job'; END IF;
  SELECT coalesce(tax_rate,10) INTO tax FROM public.business_settings WHERE org_id=j.org_id;
  INSERT INTO public.invoices(client_id,job_id,division_id,tax_rate,due_date) VALUES(j.client_id,j.id,j.division_id,coalesce(tax,10),_due) RETURNING id INTO iid;
  SELECT coalesce(sum(extract(epoch FROM (ended_at-started_at))/3600.0),0) INTO hrs FROM public.job_time_entries WHERE job_id=_job AND ended_at IS NOT NULL;
  IF hrs>0 THEN
    SELECT unit_price INTO rate FROM public.items WHERE kind='labour' AND org_id=j.org_id ORDER BY unit_price DESC LIMIT 1;
    INSERT INTO public.invoice_lines(invoice_id,description,qty,unit_price,sort) VALUES(iid,'Labour — ' || j.title,greatest(round(hrs*4)/4,0.25),coalesce(rate,0),0);
    n:=1;
  END IF;
  INSERT INTO public.invoice_lines(invoice_id,description,qty,unit_price,sort,item_id)
  SELECT iid,description,qty,unit_price,n+row_number() OVER(ORDER BY created_at,id),item_id FROM public.job_materials WHERE job_id=_job AND NOT invoiced;
  UPDATE public.job_materials SET invoiced=true WHERE job_id=_job AND NOT invoiced;
  UPDATE public.jobs SET status='invoiced' WHERE id=_job AND status IN ('work_order','in_progress','completed');
  INSERT INTO public.activity_log(job_id,user_id,message) VALUES(_job,auth.uid(),'Invoice created');
  RETURN iid;
END $$;

REVOKE ALL ON FUNCTION public.duplicate_quote(uuid),public.create_purchase_order(uuid,uuid,date,text,jsonb),public.receive_purchase_order(uuid),public.bill_purchase_order(uuid),public.send_purchase_order(uuid),public.approve_subcontractor_bill(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.duplicate_quote(uuid),public.create_purchase_order(uuid,uuid,date,text,jsonb),public.receive_purchase_order(uuid),public.bill_purchase_order(uuid),public.send_purchase_order(uuid),public.approve_subcontractor_bill(uuid) TO authenticated;