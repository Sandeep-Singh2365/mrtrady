REVOKE EXECUTE ON FUNCTION public.settle_invoice_after_payment() FROM anon, public;
ALTER FUNCTION public.status_transition_ok(text,text,text) SET search_path = public;
ALTER FUNCTION public.touch_updated_at() SET search_path = public;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.status_transition_ok(text,text,text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.status_transition_ok(text,text,text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.search_clients(_q text, _archived boolean DEFAULT false)
RETURNS SETOF public.clients LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT * FROM public.clients c
  WHERE coalesce(c.archived,false) = coalesce(_archived,false)
    AND (coalesce(_q,'') = '' OR c.name ILIKE '%'||_q||'%' OR coalesce(c.email,'') ILIKE '%'||_q||'%' OR coalesce(c.phone,'') ILIKE '%'||_q||'%' OR coalesce(c.contact_name,'') ILIKE '%'||_q||'%')
$$;
CREATE OR REPLACE FUNCTION public.search_quotes(_q text, _status text DEFAULT NULL, _archived boolean DEFAULT false)
RETURNS SETOF public.quotes LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT q.* FROM public.quotes q LEFT JOIN public.clients c ON c.id = q.client_id
  WHERE coalesce(q.archived,false) = coalesce(_archived,false)
    AND (_status IS NULL OR q.status::text = _status)
    AND (coalesce(_q,'') = '' OR q.quote_no::text ILIKE '%'||_q||'%' OR coalesce(q.title,'') ILIKE '%'||_q||'%' OR coalesce(c.name,'') ILIKE '%'||_q||'%')
$$;
CREATE OR REPLACE FUNCTION public.search_invoices(_q text, _status text DEFAULT NULL, _archived boolean DEFAULT false)
RETURNS SETOF public.invoices LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT i.* FROM public.invoices i LEFT JOIN public.clients c ON c.id = i.client_id
  WHERE coalesce(i.archived,false) = coalesce(_archived,false)
    AND (_status IS NULL OR i.status::text = _status)
    AND (coalesce(_q,'') = '' OR i.invoice_no::text ILIKE '%'||_q||'%' OR coalesce(c.name,'') ILIKE '%'||_q||'%')
$$;
REVOKE EXECUTE ON FUNCTION public.search_clients(text,boolean) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.search_quotes(text,text,boolean) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.search_invoices(text,text,boolean) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.search_clients(text,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.search_quotes(text,text,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.search_invoices(text,text,boolean) TO authenticated;