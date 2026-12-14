-- ============================================================
--  028: الأرشيف الذكي — الجداول والصلاحيات (جاهز للربط لاحقاً)
--  شغّل من: Supabase Dashboard -> SQL Editor -> New query -> Run
--  آمن: جداول جديدة باسم archive_* لا تؤثر على بوابة الصفقات
-- ============================================================

-- 1) الأدوار والصلاحيات
create table if not exists public.archive_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'secretary', -- super_admin | admin | secretary_general | secretary
  permissions jsonb not null default '{"scope":"own","actions":{},"pages":{}}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.archive_tables (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  icon text default '▤',
  description text,
  kind text not null default 'generic', -- group | outgoing | incoming | generic
  parent_id uuid references public.archive_tables(id) on delete cascade, -- شجرة: ولاية ← بريد صادر ← رد وارد
  created_by uuid references public.archive_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.archive_fields (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.archive_tables(id) on delete cascade,
  label text not null,
  key text not null,
  type text not null default 'short_text' check (type in ('short_text','long_text','number','file','date','select','text','textarea')),
  required boolean not null default false,
  options text[] not null default '{}',
  sort_order integer not null default 0
);

create table if not exists public.archive_docs (
  id uuid primary key default gen_random_uuid(),
  ref text unique,
  title text not null,
  direction text not null check (direction in ('صادر','وارد')),
  scope text not null check (scope in ('داخلي','خارجي')),
  channel text not null default 'عام', -- عام | ولاية | وزارة التعليم العالي والبحث العلمي
  table_id uuid references public.archive_tables(id) on delete set null,
  entity text,
  doc_date date not null default current_date,
  status text not null default 'مؤرشف',
  summary text,
  body text,
  tags text[] not null default '{}',
  pages integer default 1,
  accessed integer default 0,
  custom_values jsonb not null default '{}'::jsonb,
  created_by uuid references public.archive_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.archive_audit (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  user_id uuid,
  action text not null,
  detail text
);

-- 2) دوال الفحص
create or replace function public.archive_can(act text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.archive_profiles p
    where p.id = auth.uid() and p.active
      and coalesce(p.permissions -> 'actions' ->> act, 'false') = 'true'
  );
$$;

create or replace function public.archive_scope(owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.archive_profiles p
    where p.id = auth.uid() and p.active
      and (coalesce(p.permissions ->> 'scope', 'own') = 'all' or p.id = owner)
  );
$$;

-- 3) RLS
alter table public.archive_profiles enable row level security;
alter table public.archive_tables enable row level security;
alter table public.archive_fields enable row level security;
alter table public.archive_docs enable row level security;
alter table public.archive_audit enable row level security;

drop policy if exists archive_profiles_self on public.archive_profiles;
create policy archive_profiles_self on public.archive_profiles for select using (id = auth.uid() or archive_can('accounts'));

drop policy if exists archive_tables_read on public.archive_tables;
create policy archive_tables_read on public.archive_tables for select using (true);
drop policy if exists archive_tables_write on public.archive_tables;
create policy archive_tables_write on public.archive_tables for all using (archive_can('schema_create') or archive_can('schema_edit'));

drop policy if exists archive_fields_read on public.archive_fields;
create policy archive_fields_read on public.archive_fields for select using (true);
drop policy if exists archive_fields_write on public.archive_fields;
create policy archive_fields_write on public.archive_fields for all using (archive_can('schema_create') or archive_can('schema_edit'));

drop policy if exists archive_docs_read on public.archive_docs;
create policy archive_docs_read on public.archive_docs for select using (archive_scope(created_by));
drop policy if exists archive_docs_insert on public.archive_docs;
create policy archive_docs_insert on public.archive_docs for insert with check (archive_can('create'));
drop policy if exists archive_docs_update on public.archive_docs;
create policy archive_docs_update on public.archive_docs for update using (archive_can('edit') and archive_scope(created_by));
drop policy if exists archive_docs_delete on public.archive_docs;
create policy archive_docs_delete on public.archive_docs for delete using (archive_can('delete'));

drop policy if exists archive_audit_read on public.archive_audit;
create policy archive_audit_read on public.archive_audit for select using (archive_can('accounts'));
drop policy if exists archive_audit_insert on public.archive_audit;
create policy archive_audit_insert on public.archive_audit for insert with check (true);

-- 4) منح الصلاحيات
grant select on public.archive_tables, public.archive_fields to authenticated;
grant all on public.archive_profiles, public.archive_docs, public.archive_audit to authenticated;

-- 5) (افتراضي) امنح نفسك صلاحيات سوبر أدمن بعد استبدال البريد
-- update public.archive_profiles set role='super_admin', active=true,
--   permissions='{"scope":"all","actions":{"view":true,"create":true,"edit":true,"delete":true,"export":true,"search":true,"accounts":true,"schema_create":true,"schema_edit":true},"pages":{"dashboard":true,"archive":true,"ask":true,"accounts":true,"schema":true,"settings":true}}'::jsonb
-- where lower(email) = 'your-email@example.com';
