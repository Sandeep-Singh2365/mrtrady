ALTER TABLE public.business_settings
  ADD COLUMN IF NOT EXISTS legal_name text,
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS gst_registered boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS bank_name text,
  ADD COLUMN IF NOT EXISTS bank_account_name text,
  ADD COLUMN IF NOT EXISTS bsb text,
  ADD COLUMN IF NOT EXISTS account_no text;

UPDATE public.business_settings
SET bsb = coalesce(bsb, substring(payment_details from 'BSB\s*([0-9]{3}-?[0-9]{3})')),
    account_no = coalesce(account_no, substring(payment_details from 'Account\s*([0-9]{5,12})')),
    bank_account_name = coalesce(bank_account_name, name)
WHERE payment_details ~ 'BSB';
