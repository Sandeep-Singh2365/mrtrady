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
    INSERT INTO public.quote_lines(quote_id,description,qty,unit_price,sort,item_id,option_name,optional,selected)
    SELECT _doc,x->>'description',(x->>'qty')::numeric,(x->>'unit_price')::numeric,ord::int-1,nullif(x->>'item_id','')::uuid,nullif(x->>'option_name',''),coalesce((x->>'optional')::boolean,false),coalesce((x->>'selected')::boolean,true) FROM jsonb_array_elements(_lines) WITH ORDINALITY t(x,ord);
  ELSIF _kind='purchase_order' THEN
    PERFORM public.require_permission('manage_stock');
    DELETE FROM public.po_lines WHERE po_id=_doc;
    INSERT INTO public.po_lines(po_id,description,qty,unit_cost,item_id)
    SELECT _doc,x->>'description',(x->>'qty')::numeric,coalesce((x->>'unit_cost')::numeric,0),nullif(x->>'item_id','')::uuid FROM jsonb_array_elements(_lines) WITH ORDINALITY t(x,ord);
  ELSE RAISE EXCEPTION 'Unknown document kind'; END IF;
  GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;