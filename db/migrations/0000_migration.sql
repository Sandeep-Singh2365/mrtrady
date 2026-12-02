
create type public.app_role as enum ('admin','office','staff');
create type public.job_status as enum ('quote','work_order','in_progress','completed','invoiced','paid','cancelled');
create type public.doc_status as enum ('draft','sent','accepted','declined');
create type public.invoice_status as enum ('draft','sent','paid','void');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  phone text,
  color text not null default '#f97316',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role app_role not null,
  unique (user_id, role)
);
grant select, insert, update, delete on public.profiles to authenticated;
grant all on public.profiles to service_role;
grant select, insert, update, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id=_user_id and role=_role) $$;

create or replace function public.is_office(_user_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id=_user_id and role in ('admin','office')) $$;

create policy "profiles read" on public.profiles for select to authenticated using (true);
create policy "profiles update own or admin" on public.profiles for update to authenticated
  using (id = auth.uid() or public.has_role(auth.uid(),'admin'));
create policy "roles read" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.is_office(auth.uid()));
create policy "roles admin insert" on public.user_roles for insert to authenticated with check (public.has_role(auth.uid(),'admin'));
create policy "roles admin delete" on public.user_roles for delete to authenticated using (public.has_role(auth.uid(),'admin'));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), new.email);
  if not exists (select 1 from public.user_roles where role='admin') then
    insert into public.user_roles (user_id, role) values (new.id,'admin');
  else
    insert into public.user_roles (user_id, role) values (new.id,'staff');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.business_settings (
  id int primary key default 1 check (id = 1),
  name text not null default 'Mr Trady',
  phone text, email text, address text, logo_url text,
  tax_rate numeric not null default 10,
  quote_prefix text not null default 'Q-',
  invoice_prefix text not null default 'INV-',
  payment_terms_days int not null default 14,
  terms text default 'Payment due within 14 days.'
);
insert into public.business_settings (id) values (1);
grant select, update on public.business_settings to authenticated;
grant all on public.business_settings to service_role;
alter table public.business_settings enable row level security;
create policy "settings read" on public.business_settings for select to authenticated using (true);
create policy "settings admin update" on public.business_settings for update to authenticated using (public.has_role(auth.uid(),'admin'));

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_name text, email text, phone text,
  billing_address text, notes text,
  created_at timestamptz not null default now()
);
create table public.client_sites (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  label text not null default 'Main site',
  address text not null,
  access_notes text,
  created_at timestamptz not null default now()
);
create table public.items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  kind text not null default 'material' check (kind in ('labour','material','service')),
  unit_price numeric not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  job_no int generated always as identity,
  client_id uuid references public.clients(id) on delete set null,
  site_id uuid references public.client_sites(id) on delete set null,
  title text not null,
  description text,
  status job_status not null default 'work_order',
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  assigned_to uuid references public.profiles(id) on delete set null,
  signature_url text,
  signed_by text,
  completed_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create table public.job_notes (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  author_id uuid default auth.uid() references public.profiles(id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);
create table public.job_photos (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  path text not null,
  uploaded_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.job_time_entries (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.jobs(id) on delete cascade,
  user_id uuid default auth.uid() references public.profiles(id) on delete set null,
  message text not null,
  created_at timestamptz not null default now()
);
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  quote_no int generated always as identity (start with 1001),
  client_id uuid references public.clients(id) on delete set null,
  job_id uuid references public.jobs(id) on delete set null,
  title text not null default 'Quote',
  status doc_status not null default 'draft',
  issue_date date not null default current_date,
  valid_until date,
  tax_rate numeric not null default 10,
  notes text,
  created_at timestamptz not null default now()
);
create table public.quote_lines (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  description text not null,
  qty numeric not null default 1,
  unit_price numeric not null default 0,
  sort int not null default 0
);
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no int generated always as identity (start with 1001),
  client_id uuid references public.clients(id) on delete set null,
  job_id uuid references public.jobs(id) on delete set null,
  quote_id uuid references public.quotes(id) on delete set null,
  status invoice_status not null default 'draft',
  issue_date date not null default current_date,
  due_date date,
  paid_at timestamptz,
  tax_rate numeric not null default 10,
  notes text,
  created_at timestamptz not null default now()
);
create table public.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  description text not null,
  qty numeric not null default 1,
  unit_price numeric not null default 0,
  sort int not null default 0
);

grant select, insert, update, delete on public.clients, public.client_sites, public.items, public.jobs,
  public.job_notes, public.job_photos, public.job_time_entries, public.activity_log,
  public.quotes, public.quote_lines, public.invoices, public.invoice_lines to authenticated;
grant all on public.clients, public.client_sites, public.items, public.jobs,
  public.job_notes, public.job_photos, public.job_time_entries, public.activity_log,
  public.quotes, public.quote_lines, public.invoices, public.invoice_lines to service_role;

alter table public.clients enable row level security;
alter table public.client_sites enable row level security;
alter table public.items enable row level security;
alter table public.jobs enable row level security;
alter table public.job_notes enable row level security;
alter table public.job_photos enable row level security;
alter table public.job_time_entries enable row level security;
alter table public.activity_log enable row level security;
alter table public.quotes enable row level security;
alter table public.quote_lines enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_lines enable row level security;

create or replace function public.is_assigned(_job uuid, _user uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.jobs where id=_job and assigned_to=_user) $$;

create policy "office all clients" on public.clients for all to authenticated using (public.is_office(auth.uid())) with check (public.is_office(auth.uid()));
create policy "office all sites" on public.client_sites for all to authenticated using (public.is_office(auth.uid())) with check (public.is_office(auth.uid()));
create policy "office all items" on public.items for all to authenticated using (public.is_office(auth.uid())) with check (public.is_office(auth.uid()));
create policy "office all jobs" on public.jobs for all to authenticated using (public.is_office(auth.uid())) with check (public.is_office(auth.uid()));
create policy "office all notes" on public.job_notes for all to authenticated using (public.is_office(auth.uid())) with check (public.is_office(auth.uid()));
create policy "office all photos" on public.job_photos for all to authenticated using (public.is_office(auth.uid())) with check (public.is_office(auth.uid()));
create policy "office all time" on public.job_time_entries for all to authenticated using (public.is_office(auth.uid())) with check (public.is_office(auth.uid()));
create policy "office all activity" on public.activity_log for all to authenticated using (public.is_office(auth.uid())) with check (public.is_office(auth.uid()));
create policy "office all quotes" on public.quotes for all to authenticated using (public.is_office(auth.uid())) with check (public.is_office(auth.uid()));
create policy "office all qlines" on public.quote_lines for all to authenticated using (public.is_office(auth.uid())) with check (public.is_office(auth.uid()));
create policy "office all invoices" on public.invoices for all to authenticated using (public.is_office(auth.uid())) with check (public.is_office(auth.uid()));
create policy "office all ilines" on public.invoice_lines for all to authenticated using (public.is_office(auth.uid())) with check (public.is_office(auth.uid()));

create policy "staff read items" on public.items for select to authenticated using (true);
create policy "staff read own jobs" on public.jobs for select to authenticated using (assigned_to = auth.uid());
create policy "staff update own jobs" on public.jobs for update to authenticated using (assigned_to = auth.uid()) with check (assigned_to = auth.uid());
create policy "staff read clients of jobs" on public.clients for select to authenticated
  using (exists (select 1 from public.jobs j where j.client_id = clients.id and j.assigned_to = auth.uid()));
create policy "staff read sites of jobs" on public.client_sites for select to authenticated
  using (exists (select 1 from public.jobs j where j.site_id = client_sites.id and j.assigned_to = auth.uid()));
create policy "staff notes read" on public.job_notes for select to authenticated using (public.is_assigned(job_id, auth.uid()));
create policy "staff notes add" on public.job_notes for insert to authenticated with check (public.is_assigned(job_id, auth.uid()) and author_id = auth.uid());
create policy "staff photos read" on public.job_photos for select to authenticated using (public.is_assigned(job_id, auth.uid()));
create policy "staff photos add" on public.job_photos for insert to authenticated with check (public.is_assigned(job_id, auth.uid()));
create policy "staff time read" on public.job_time_entries for select to authenticated using (user_id = auth.uid());
create policy "staff time add" on public.job_time_entries for insert to authenticated with check (user_id = auth.uid() and public.is_assigned(job_id, auth.uid()));
create policy "staff time update" on public.job_time_entries for update to authenticated using (user_id = auth.uid());
create policy "staff activity read" on public.activity_log for select to authenticated using (public.is_assigned(job_id, auth.uid()));
create policy "staff activity add" on public.activity_log for insert to authenticated with check (public.is_assigned(job_id, auth.uid()));

create policy "job files read" on storage.objects for select to authenticated using (bucket_id = 'job-files');
create policy "job files upload" on storage.objects for insert to authenticated with check (bucket_id = 'job-files');

insert into public.items (name, kind, unit_price, description) values
 ('Standard labour (per hour)','labour',95,'Qualified tradesperson'),
 ('Apprentice labour (per hour)','labour',55,null),
 ('Call-out fee','service',80,'Includes first 15 minutes'),
 ('Copper pipe 15mm (per m)','material',12.5,null),
 ('Mixer tap','material',189,'Chrome kitchen mixer'),
 ('Double power point','material',38,null);

insert into public.clients (id, name, contact_name, email, phone, billing_address) values
 ('11111111-1111-1111-1111-111111111111','Harbour View Cafe','Lena Ortiz','lena@harbourview.example','0400 111 222','12 Wharf St, Sydney NSW'),
 ('22222222-2222-2222-2222-222222222222','Greenleaf Property Group','Tom Becker','tom@greenleaf.example','0400 333 444','Level 3, 88 King St, Sydney NSW'),
 ('33333333-3333-3333-3333-333333333333','Priya Nair','Priya Nair','priya@example.com','0400 555 666','7 Elm Ave, Newtown NSW');
insert into public.client_sites (id, client_id, label, address) values
 ('aaaaaaa1-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','Cafe','12 Wharf St, Sydney NSW'),
 ('aaaaaaa2-0000-0000-0000-000000000002','22222222-2222-2222-2222-222222222222','Unit block A','40 Bay Rd, Balmain NSW'),
 ('aaaaaaa3-0000-0000-0000-000000000003','33333333-3333-3333-3333-333333333333','Home','7 Elm Ave, Newtown NSW');
insert into public.jobs (client_id, site_id, title, description, status, scheduled_start, scheduled_end) values
 ('11111111-1111-1111-1111-111111111111','aaaaaaa1-0000-0000-0000-000000000001','Leaking kitchen tap','Replace mixer tap behind counter','work_order', date_trunc('day', now()) + interval '9 hours', date_trunc('day', now()) + interval '11 hours'),
 ('22222222-2222-2222-2222-222222222222','aaaaaaa2-0000-0000-0000-000000000002','Install power points','3 double GPOs in common room','work_order', null, null),
 ('33333333-3333-3333-3333-333333333333','aaaaaaa3-0000-0000-0000-000000000003','Hot water inspection','No hot water since Monday','quote', null, null);
