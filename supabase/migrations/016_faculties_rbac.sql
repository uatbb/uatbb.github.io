-- ============================================================
--  016: الكليات + نظام إدارة الحسابات المتطور (البيانات)
--  ════════════════════════════════════════════════════════════
--  يضيف (إضافي فقط — لا يغيّر سلوك النظام الحالي):
--   1) جدول الكليات faculties + تعبئة (4 كليات + المكتب المركزي)
--   2) جدول الحسابات المتقدمة profiles (دور + كلية + حالة نشط)
--      ويُرحَّل منه المستخدمون الحاليون
--   3) عمود faculty_id على الاستشارات
--   4) تحديث العرض العام tenders_public ليحمل بيانات الكلية
--   5) دوال مساعدة (my_profile / my_role / my_faculty)
--  ────────────────────────────────────────────────────────────
--  الشرط: شُغِّل بعد 015 (secure_link) — وهو منشور.
--  الصلاحيات (RBAC) تضاف في 017.
--  التشغيل: Supabase Dashboard -> SQL Editor -> Run
-- ============================================================

-- 1) الكليات
create table if not exists public.faculties (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name_ar text not null,
  name_fr text not null,
  color text not null default '#475569',
  icon text not null default '🏛️',
  is_central boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into public.faculties (code, name_ar, name_fr, color, icon, is_central, sort_order) values
  ('central',   'المكتب المركزي', 'Bureau Central',      '#475569', '🏛️', true,  0),
  ('sciences',  'كلية العلوم',     'Faculté des Sciences', '#2563eb', '🔬', false, 1),
  ('law',       'كلية الحقوق',     'Faculté de Droit',     '#7c3aed', '⚖️', false, 2),
  ('languages', 'كلية اللغات',     'Faculté des Langues',  '#059669', '🌍', false, 3),
  ('economics', 'كلية الاقتصاد',   'Faculté d’Économie',   '#d97706', '📊', false, 4)
on conflict (code) do nothing;

-- 2) الحسابات المتقدمة (profiles)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'viewer',   -- super_admin | faculty_admin | committee | opener | viewer
  faculty_id uuid references public.faculties(id) on delete set null,  -- null = مركز (يرى الكل)
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ترحيل المستخدمين الحاليين (admin -> super_admin)
insert into public.profiles (id, email, full_name, role, faculty_id, is_active)
select
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data ->> 'full_name', ''),
  case
    when u.raw_app_meta_data ->> 'role' = 'admin'     then 'super_admin'
    when u.raw_app_meta_data ->> 'role' = 'opener'    then 'opener'
    when u.raw_app_meta_data ->> 'role' = 'committee' then 'committee'
    else 'viewer'
  end,
  null,
  true
from auth.users u
on conflict (id) do nothing;

-- 3) عمود الكلية على الاستشارات
alter table public.tenders add column if not exists faculty_id uuid
  references public.faculties(id) on delete set null;

-- 4) العرض العام مع بيانات الكلية
drop view if exists public.tenders_public;
create view public.tenders_public as
  select t.id, t.reference, t.kind, t.title, t.duration, t.opening_date, t.status,
         t.opened_at, t.secure_link, t.faculty_id,
         f.name_ar as faculty_name, f.name_fr as faculty_name_fr,
         f.color   as faculty_color,  f.icon  as faculty_icon
  from public.tenders t
  left join public.faculties f on f.id = t.faculty_id
  where t.status in ('published','opened');

grant select on public.tenders_public to anon, authenticated;

-- 5) RLS مبدئي (قراءة الكليات + الملف الشخصي الذاتي)
alter table public.faculties enable row level security;
drop policy if exists "faculties_staff_read" on public.faculties;
create policy "faculties_staff_read" on public.faculties for select using (true);

alter table public.profiles enable row level security;
drop policy if exists "profiles_self_read" on public.profiles;
create policy "profiles_self_read" on public.profiles for select using (auth.uid() = id);

-- 6) دوال مساعدة (تُستخدم في 017 وواجهة اللوحة)
create or replace function public.my_profile()
returns public.profiles language sql stable security definer set search_path = public as
$$ select * from public.profiles where id = auth.uid() $$;

create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as
$$ select role from public.my_profile() $$;

create or replace function public.my_faculty()
returns uuid language sql stable security definer set search_path = public as
$$ select faculty_id from public.my_profile() $$;
