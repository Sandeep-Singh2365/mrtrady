ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS pushed_at timestamptz;
UPDATE public.notifications SET pushed_at = now() WHERE pushed_at IS NULL;
CREATE INDEX IF NOT EXISTS notifications_unpushed ON public.notifications(created_at) WHERE pushed_at IS NULL;