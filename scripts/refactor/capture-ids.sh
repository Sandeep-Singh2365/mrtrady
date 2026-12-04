#!/bin/sh
# Prints the record ids/tokens capture.py needs, taken from the demo owner's current business in mt_run.
R=${1:-postgresql://mt_owner:mt@127.0.0.1:5432/mt_run}
psql "$R" -At <<'SQL'
with o as (select public.current_org_for(id) org from auth.users where email='owner@demo.mrtrady.com.au')
select json_build_object(
 'job', (select id from jobs, o where org_id=o.org and status='in_progress' and not archived order by created_at, id limit 1),
 'quote', (select id from quotes, o where org_id=o.org order by created_at, id limit 1),
 'invoice', (select id from invoices, o where org_id=o.org order by created_at, id limit 1),
 'client', (select id from clients, o where org_id=o.org order by created_at, id limit 1),
 'portal_token', (select portal_token from clients, o where org_id=o.org and portal_token is not null order by created_at limit 1),
 'share_token', (select share_token from quotes, o where org_id=o.org and share_token is not null order by created_at limit 1),
 'track_token', (select track_token from jobs, o where org_id=o.org and track_token is not null order by created_at limit 1),
 'feedback_token', (select feedback_token from jobs, o where org_id=o.org and feedback_token is not null order by created_at limit 1),
 'contract_token', (select token from contracts, o where org_id=o.org and token is not null order by created_at limit 1),
 'hub_token', (select portal_token from clients, o where org_id=o.org and portal_token is not null order by created_at limit 1))
SQL
