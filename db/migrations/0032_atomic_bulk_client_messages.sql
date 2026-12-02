CREATE OR REPLACE FUNCTION public.queue_client_messages(_channel text, _audience text, _tag text, _months integer, _subject text, _body text)
RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE cutoff timestamptz; n integer; org uuid:=public.current_org_id();
BEGIN
  PERFORM public.require_permission('manage_campaigns');
  IF _channel NOT IN ('email','sms') OR _audience NOT IN ('all','tag','winback') THEN RAISE EXCEPTION 'Invalid message options'; END IF;
  IF _months IS NOT NULL AND (_months<1 OR _months>120) THEN RAISE EXCEPTION 'Months must be between 1 and 120'; END IF;
  cutoff:=CASE WHEN _audience='winback' THEN now()-(coalesce(_months,6) || ' months')::interval ELSE NULL END;
  INSERT INTO public.message_log(channel,client_id,to_addr,subject,body,template_key,status)
  SELECT _channel,c.id,CASE WHEN _channel='sms' THEN c.phone ELSE c.email END,_subject,replace(_body,'{{client_name}}',c.name),'bulk','queued'
  FROM public.clients c WHERE c.org_id=org AND NOT c.marketing_opt_out
    AND (_audience<>'tag' OR EXISTS(SELECT 1 FROM unnest(c.tags) t WHERE lower(t)=lower(coalesce(_tag,''))))
    AND (cutoff IS NULL OR NOT EXISTS(SELECT 1 FROM public.jobs j WHERE j.client_id=c.id AND j.created_at>cutoff))
    AND (CASE WHEN _channel='sms' THEN c.phone ELSE c.email END) IS NOT NULL;
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.queue_client_messages(text,text,text,integer,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.queue_client_messages(text,text,text,integer,text,text) TO authenticated;