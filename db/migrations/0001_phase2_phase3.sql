create extension if not exists pgcrypto;

alter table public.quotes add column if not exists share_token text not null default encode(gen_random_bytes(16),'hex'),
  add column if not exists accepted_name text, add column if not exists accepted_signature text,
  add column if not exists decline_reason text, add column if not exists responded_at timestamptz;
create unique index if not exists quotes_share_token_idx on public.quotes(share_token);
alter table public.clients add column if not exists portal_token text not null default encode(gen_random_bytes(16),'hex');
create unique index if not exists clients_portal_token_idx on public.clients(portal_token);
alter table public.jobs add column if not exists feedback_token text not null default encode(gen_random_bytes(16),'hex'),
  add column if not exists recurring_rule_id uuid;
alter table public.business_settings add column if not exists remind_booking boolean not null default true,
  add column if not exists remind_overdue boolean not null default true,
  add column if not exists remind_quote boolean not null default true;
alter table public.items add column if not exists track_stock boolean not null default false,
  add column if not exists stock_qty numeric not null default 0,
  add column if not exists reorder_level numeric not null default 0;
alter table public.invoice_lines add column if not exists item_id uuid references public.items(id) on delete set null;
alter table public.quote_lines add column if not exists item_id uuid references public.items(id) on delete set null;
alter table public.job_time_entries add column if not exists lat double precision, add column if not exists lng double precision;

create table public.message_templates (id uuid primary key default gen_random_uuid(), key text not null unique, name text not null, channel text not null default 'email', subject text, body text not null);
create table public.message_log (id uuid primary key default gen_random_uuid(), channel text not null default 'email', template_key text, to_addr text, subject text, body text not null, status text not null default 'queued', job_id uuid references public.jobs(id) on delete cascade, client_id uuid references public.clients(id) on delete cascade, invoice_id uuid references public.invoices(id) on delete cascade, quote_id uuid references public.quotes(id) on delete cascade, created_at timestamptz not null default now());
create table public.recurring_rules (id uuid primary key default gen_random_uuid(), job_id uuid not null references public.jobs(id) on delete cascade, unit text not null default 'week', every integer not null default 1, next_date date not null, end_date date, active boolean not null default true, created_at timestamptz not null default now());
create table public.forms (id uuid primary key default gen_random_uuid(), name text not null, created_at timestamptz not null default now());
create table public.form_fields (id uuid primary key default gen_random_uuid(), form_id uuid not null references public.forms(id) on delete cascade, label text not null, kind text not null default 'checkbox', sort integer not null default 0);
create table public.job_forms (id uuid primary key default gen_random_uuid(), job_id uuid not null references public.jobs(id) on delete cascade, form_id uuid not null references public.forms(id) on delete cascade, answers jsonb not null default '{}'::jsonb, completed_at timestamptz, created_at timestamptz not null default now());
create table public.payments (id uuid primary key default gen_random_uuid(), invoice_id uuid not null references public.invoices(id) on delete cascade, amount numeric not null, method text not null default 'bank', reference text, paid_at date not null default current_date, created_at timestamptz not null default now());
create table public.credit_notes (id uuid primary key default gen_random_uuid(), invoice_id uuid not null references public.invoices(id) on delete cascade, amount numeric not null, reason text, issued_at date not null default current_date, created_at timestamptz not null default now());
create table public.suppliers (id uuid primary key default gen_random_uuid(), name text not null, email text, phone text, created_at timestamptz not null default now());
create table public.bills (id uuid primary key default gen_random_uuid(), supplier_id uuid references public.suppliers(id) on delete set null, bill_no text, issue_date date not null default current_date, due_date date, amount numeric not null default 0, tax numeric not null default 0, paid_at date, job_id uuid references public.jobs(id) on delete set null, notes text, created_at timestamptz not null default now());
create table public.expenses (id uuid primary key default gen_random_uuid(), job_id uuid references public.jobs(id) on delete cascade, description text not null, category text not null default 'materials', amount numeric not null default 0, tax numeric not null default 0, spent_on date not null default current_date, created_at timestamptz not null default now());
create table public.staff_locations (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade, lat double precision not null, lng double precision not null, recorded_at timestamptz not null default now());
create index staff_locations_user_time on public.staff_locations(user_id, recorded_at desc);
create table public.stock_movements (id uuid primary key default gen_random_uuid(), item_id uuid not null references public.items(id) on delete cascade, change numeric not null, reason text not null default 'adjustment', invoice_line_id uuid, created_at timestamptz not null default now());
create table public.feedback (id uuid primary key default gen_random_uuid(), job_id uuid not null unique references public.jobs(id) on delete cascade, rating integer not null, comment text, created_at timestamptz not null default now());

grant select, insert, update, delete on public.message_templates, public.message_log, public.recurring_rules, public.forms, public.form_fields, public.job_forms, public.payments, public.credit_notes, public.suppliers, public.bills, public.expenses, public.staff_locations, public.stock_movements, public.feedback to authenticated;
grant all on public.message_templates, public.message_log, public.recurring_rules, public.forms, public.form_fields, public.job_forms, public.payments, public.credit_notes, public.suppliers, public.bills, public.expenses, public.staff_locations, public.stock_movements, public.feedback to service_role;

do $$ declare t text; begin
  foreach t in array array['message_templates','message_log','recurring_rules','forms','form_fields','job_forms','payments','credit_notes','suppliers','bills','expenses','staff_locations','stock_movements','feedback'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "office all %s" on public.%I for all to authenticated using (public.is_office(auth.uid())) with check (public.is_office(auth.uid()))', t, t);
  end loop; end $$;
create policy "staff read forms" on public.forms for select to authenticated using (true);
create policy "staff read form fields" on public.form_fields for select to authenticated using (true);
create policy "staff read job forms" on public.job_forms for select to authenticated using (public.is_assigned(job_id, auth.uid()));
create policy "staff update job forms" on public.job_forms for update to authenticated using (public.is_assigned(job_id, auth.uid())) with check (public.is_assigned(job_id, auth.uid()));
create policy "staff add location" on public.staff_locations for insert to authenticated with check (user_id = auth.uid());

-- stock: movements adjust item qty; invoice lines with tracked items deduct stock
create or replace function public.apply_stock_movement() returns trigger language plpgsql security definer set search_path = public as $$
begin update public.items set stock_qty = stock_qty + new.change where id = new.item_id; return new; end $$;
create trigger stock_movement_apply after insert on public.stock_movements for each row execute function public.apply_stock_movement();

create or replace function public.invoice_line_stock() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE','DELETE') and old.item_id is not null and exists (select 1 from items where id=old.item_id and track_stock) then
    insert into stock_movements(item_id, change, reason, invoice_line_id) values (old.item_id, old.qty, 'invoice line removed/changed', old.id);
  end if;
  if tg_op in ('INSERT','UPDATE') and new.item_id is not null and exists (select 1 from items where id=new.item_id and track_stock) then
    insert into stock_movements(item_id, change, reason, invoice_line_id) values (new.item_id, -new.qty, 'used on invoice', new.id);
  end if;
  return coalesce(new, old);
end $$;
create trigger invoice_line_stock_trg after insert or update of qty, item_id or delete on public.invoice_lines for each row execute function public.invoice_line_stock();

-- recurring job generation
create or replace function public.generate_recurring_jobs() returns integer language plpgsql security definer set search_path = public as $$
declare r record; j record; n integer := 0; dur interval;
begin
  for r in select * from recurring_rules where active and next_date <= current_date + 14 and (end_date is null or next_date <= end_date) loop
    select * into j from jobs where id = r.job_id;
    if j.id is null then continue; end if;
    dur := coalesce(j.scheduled_end - j.scheduled_start, interval '2 hours');
    insert into jobs(client_id, site_id, title, description, status, assigned_to, scheduled_start, scheduled_end, recurring_rule_id, created_by)
    values (j.client_id, j.site_id, j.title, j.description, 'work_order', j.assigned_to,
      (r.next_date + coalesce(j.scheduled_start::time, time '08:00')), (r.next_date + coalesce(j.scheduled_start::time, time '08:00')) + dur, r.id, j.created_by);
    update recurring_rules set next_date = case unit when 'month' then (next_date + make_interval(months => every))::date else (next_date + make_interval(weeks => every))::date end where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.generate_recurring_jobs() from public, anon;
grant execute on function public.generate_recurring_jobs() to authenticated;

-- reminders: queue messages into message_log
create or replace function public.queue_reminders() returns integer language plpgsql security definer set search_path = public as $$
declare s record; n integer := 0;
begin
  select * into s from business_settings where id = 1;
  if s.remind_booking then
    insert into message_log(channel, template_key, to_addr, subject, body, job_id, client_id)
    select 'email','booking_reminder', c.email, 'Reminder: booking tomorrow', 'Hi '||c.name||', a reminder that job #'||j.job_no||' ('||j.title||') is booked for '||to_char(j.scheduled_start,'DD Mon HH12:MI AM')||'.', j.id, c.id
    from jobs j join clients c on c.id=j.client_id
    where j.scheduled_start::date = current_date + 1 and j.status in ('work_order')
      and not exists (select 1 from message_log m where m.job_id=j.id and m.template_key='booking_reminder' and m.created_at::date=current_date);
    get diagnostics n = row_count;
  end if;
  if s.remind_overdue then
    insert into message_log(channel, template_key, to_addr, subject, body, invoice_id, client_id)
    select 'email','overdue_reminder', c.email, 'Overdue invoice '||s.invoice_prefix||i.invoice_no, 'Hi '||c.name||', invoice '||s.invoice_prefix||i.invoice_no||' is now '||(current_date-i.due_date)||' days overdue.', i.id, c.id
    from invoices i join clients c on c.id=i.client_id
    where i.status='sent' and i.due_date is not null and (current_date - i.due_date) in (3,7,14);
  end if;
  if s.remind_quote then
    insert into message_log(channel, template_key, to_addr, subject, body, quote_id, client_id)
    select 'email','quote_followup', c.email, 'Following up on your quote', 'Hi '||c.name||', just checking in on quote '||s.quote_prefix||q.quote_no||'.', q.id, c.id
    from quotes q join clients c on c.id=q.client_id
    where q.status='sent' and q.issue_date = current_date - 3;
  end if;
  return n;
end $$;
revoke execute on function public.queue_reminders() from public, anon;
grant execute on function public.queue_reminders() to authenticated;

-- schedule daily (if pg_cron available)
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('mr-trady-daily', '0 20 * * *', 'select public.generate_recurring_jobs(); select public.queue_reminders();');
exception when others then raise notice 'pg_cron unavailable: %', sqlerrm; end $$;

insert into public.message_templates(key, name, channel, subject, body) values
 ('quote_send','Send quote','email','Your quote {{quote_no}} from {{business}}','Hi {{client}}, please view and accept your quote here: {{link}}'),
 ('invoice_send','Send invoice','email','Invoice {{invoice_no}} from {{business}}','Hi {{client}}, your invoice is ready: {{link}}'),
 ('on_my_way','On my way','sms',null,'Hi {{client}}, {{staff}} from {{business}} is on the way now.'),
 ('booking_confirm','Booking confirmation','email','Booking confirmed','Hi {{client}}, job #{{job_no}} is booked for {{date}}.'),
 ('feedback','Feedback request','email','How did we do?','Hi {{client}}, tell us how we went: {{link}}')
on conflict (key) do nothing;