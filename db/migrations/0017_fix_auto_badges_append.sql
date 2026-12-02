CREATE OR REPLACE FUNCTION public.job_auto_badges() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE auto text[] := ARRAY['VIP Client','Overdue 30+ days','Quote unopened 48h','Hazard on site']; b text[] := '{}';
BEGIN
  IF EXISTS (SELECT 1 FROM clients c WHERE c.id = NEW.client_id AND EXISTS (SELECT 1 FROM unnest(c.tags) t WHERE lower(t) = 'vip')) THEN b := array_append(b, 'VIP Client'::text); END IF;
  IF EXISTS (SELECT 1 FROM invoices i WHERE i.job_id = NEW.id AND i.status NOT IN ('paid','void') AND i.due_date <= current_date - 30) THEN b := array_append(b, 'Overdue 30+ days'::text); END IF;
  IF EXISTS (SELECT 1 FROM quotes q WHERE q.job_id = NEW.id AND q.status = 'sent' AND q.viewed_at IS NULL AND q.issue_date <= current_date - 2) THEN b := array_append(b, 'Quote unopened 48h'::text); END IF;
  IF EXISTS (SELECT 1 FROM safety_checks s WHERE s.job_id = NEW.id AND coalesce(s.answers->>'hazards','false') = 'true') THEN b := array_append(b, 'Hazard on site'::text); END IF;
  NEW.badges := ARRAY(SELECT x FROM unnest(coalesce(NEW.badges,'{}'::text[])) x WHERE NOT x = ANY(auto)) || b;
  RETURN NEW;
END $$;