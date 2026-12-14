-- ============================================================
--  023: جمع أرقام المتعاملين من تحميلات QR + اقتراحات ذكية
--  - operators: قاعدة أرقام المتعاملين حسب المكتب
--  - trigger: كل تحميل QR جديد يُخزَّن تلقائيًا في operators
--  - backfill: يجمع التحميلات السابقة
--  التشغيل: Supabase Dashboard -> SQL Editor -> الصق الكل -> Run
-- ============================================================

alter table public.tenders
  add column if not exists title_fr text;

create table if not exists public.operators (
  id uuid primary key default gen_random_uuid(),
  company text not null default '',
  phone text not null,
  email text,
  faculty_id uuid references public.faculties(id) on delete set null,
  scope_key uuid not null,
  last_title text,
  last_title_fr text,
  total_downloads integer not null default 1,
  last_seen_at timestamptz not null default now(),
  unique (phone, scope_key)
);

alter table public.operators enable row level security;

drop policy if exists "operators_select" on public.operators;
create policy "operators_select" on public.operators
  for select to authenticated
  using (public.can_act('logs'));

create or replace function public.capture_operator()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  f uuid;
  zero uuid := '00000000-0000-0000-0000-000000000000';
  v_phone text;
  v_company text;
begin
  v_phone := trim(coalesce(new.phone, ''));
  v_company := trim(coalesce(new.company, ''));
  if v_phone = '' then
    return new;
  end if;

  begin
    select faculty_id into f
    from public.tenders
    where id = new.tender_id;
  exception when others then
    f := null;
  end;

  insert into public.operators (
    company, phone, email, faculty_id, scope_key,
    last_title, last_title_fr, total_downloads, last_seen_at
  )
  select
    v_company,
    v_phone,
    nullif(trim(new.email), ''),
    f,
    coalesce(f, zero),
    t.title,
    t.title_fr,
    1,
    now()
  from public.tenders t
  where t.id = new.tender_id
  on conflict (phone, scope_key) do update
    set
      email = coalesce(excluded.email, operators.email),
      faculty_id = coalesce(excluded.faculty_id, operators.faculty_id),
      last_title = coalesce(excluded.last_title, operators.last_title),
      last_title_fr = coalesce(excluded.last_title_fr, operators.last_title_fr),
      total_downloads = operators.total_downloads + 1,
      last_seen_at = now();

  return new;
end;
$$;

drop trigger if exists downloads_capture_operator_trg on public.downloads;
create trigger downloads_capture_operator_trg
  after insert on public.downloads
  for each row
  execute function public.capture_operator();

-- جمع الأرقام السابقة من التحميلات القديمة
with ranked as (
  select
    d.company,
    d.phone,
    d.email,
    t.faculty_id,
    t.title,
    t.title_fr,
    d.downloaded_at,
    row_number() over (
      partition by trim(d.phone), coalesce(t.faculty_id, '00000000-0000-0000-0000-000000000000'::uuid)
      order by d.downloaded_at desc
    ) as rn,
    count(*) over (
      partition by trim(d.phone), coalesce(t.faculty_id, '00000000-0000-0000-0000-000000000000'::uuid)
    ) as cnt
  from public.downloads d
  join public.tenders t on t.id = d.tender_id
  where trim(coalesce(d.phone, '')) <> ''
)
insert into public.operators (
  company, phone, email, faculty_id, scope_key,
  last_title, last_title_fr, total_downloads, last_seen_at
)
select
  trim(r.company),
  trim(r.phone),
  nullif(trim(r.email), ''),
  r.faculty_id,
  coalesce(r.faculty_id, '00000000-0000-0000-0000-000000000000'::uuid),
  r.title,
  r.title_fr,
  r.cnt,
  r.downloaded_at
from ranked r
where r.rn = 1
on conflict (phone, scope_key) do update
  set
    company = excluded.company,
    email = coalesce(excluded.email, operators.email),
    faculty_id = coalesce(excluded.faculty_id, operators.faculty_id),
    last_title = coalesce(excluded.last_title, operators.last_title),
    last_title_fr = coalesce(excluded.last_title_fr, operators.last_title_fr),
    total_downloads = greatest(operators.total_downloads, excluded.total_downloads),
    last_seen_at = greatest(operators.last_seen_at, excluded.last_seen_at);