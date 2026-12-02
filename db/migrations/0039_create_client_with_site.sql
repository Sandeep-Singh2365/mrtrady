CREATE OR REPLACE FUNCTION public.create_client_with_site(_client jsonb, _site_address text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  INSERT INTO public.clients (name, contact_name, email, phone, billing_address, notes)
  VALUES (_client->>'name', _client->>'contact_name', _client->>'email', _client->>'phone', _client->>'billing_address', _client->>'notes')
  RETURNING id INTO _id;
  IF coalesce(trim(_site_address), '') <> '' THEN
    INSERT INTO public.client_sites (client_id, label, address) VALUES (_id, 'Main site', _site_address);
  END IF;
  RETURN _id;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_client_with_site(jsonb, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_client_with_site(jsonb, text) TO authenticated, service_role;