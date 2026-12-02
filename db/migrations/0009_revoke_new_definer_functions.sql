REVOKE EXECUTE ON FUNCTION public.audit_row() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.job_auto_badges() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.refresh_auto_badges() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.safety_touch_job() FROM PUBLIC, anon, authenticated;