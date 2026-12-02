CREATE OR REPLACE FUNCTION public.seed_services_on_settings() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM organizations WHERE id = NEW.org_id AND slug LIKE 'demo-%') THEN RETURN NEW; END IF;
  PERFORM public.seed_trade_services(NEW.org_id);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.seed_services_on_settings() FROM public, anon, authenticated;
COMMENT ON COLUMN public.business_settings.booking_deposit_pct IS 'DEPRECATED: online booking uses default_deposit_pct';
UPDATE public.items SET is_favourite = true WHERE (name ILIKE 'Call-out%' OR name ILIKE 'Labour — standard%') AND NOT is_favourite;