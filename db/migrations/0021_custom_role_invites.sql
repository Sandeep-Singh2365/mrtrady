
CREATE OR REPLACE FUNCTION public.accept_invitation(_token text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE i record; em text;
BEGIN
  SELECT email INTO em FROM auth.users WHERE id = auth.uid();
  SELECT * INTO i FROM invitations WHERE token = _token AND accepted_at IS NULL AND expires_at > now();
  IF i IS NULL THEN RAISE EXCEPTION 'This invite has expired or was already used'; END IF;
  IF lower(i.email) <> lower(coalesce(em,'')) THEN RAISE EXCEPTION 'This invite was sent to a different email address'; END IF;
  IF NOT EXISTS (SELECT 1 FROM organization_members WHERE org_id = i.org_id AND user_id = auth.uid()) THEN
    IF public.seat_count(i.org_id) >= public.seat_limit(i.org_id) THEN RAISE EXCEPTION 'This business has used all its user seats. Ask the owner to add a seat.'; END IF;
    INSERT INTO organization_members (org_id, user_id, role, custom_role_id) VALUES (i.org_id, auth.uid(), i.role, i.custom_role_id);
  END IF;
  UPDATE invitations SET accepted_at = now() WHERE id = i.id;
  UPDATE profiles SET active_org_id = i.org_id WHERE id = auth.uid();
  RETURN i.org_id;
END $function$;
-- Office "Run reminders now" button
GRANT EXECUTE ON FUNCTION public.queue_reminders(), public.generate_recurring_jobs() TO authenticated;
