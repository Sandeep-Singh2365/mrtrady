ALTER TABLE public.items ADD COLUMN IF NOT EXISTS sku text, ADD COLUMN IF NOT EXISTS supplier text, ADD COLUMN IF NOT EXISTS markup_pct numeric;
CREATE INDEX IF NOT EXISTS items_sku_idx ON public.items(sku);
ALTER TABLE public.client_assets ADD COLUMN IF NOT EXISTS barcode text;