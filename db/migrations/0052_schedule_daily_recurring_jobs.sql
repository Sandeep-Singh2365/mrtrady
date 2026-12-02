-- 0001 scheduled this job only "if pg_cron available". On the new platform cron.schedule() is provided by
-- db/compat (run by the API scheduler), so schedule it explicitly. Same job name, time and SQL as the live DB.
SELECT cron.schedule('mr-trady-daily', '0 20 * * *', 'select public.generate_recurring_jobs(); select public.queue_reminders();');
