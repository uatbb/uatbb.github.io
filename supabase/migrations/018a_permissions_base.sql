-- ============================================================
--  018a: الصلاحيات الدقيقة — الأساس (آمن: جدول profiles فقط)
--  ════════════════════════════════════════════════════════════
--  يضيف (إضافي فقط — لا يمسّ tenders / downloads / QR):
--   1) profiles.permissions : jsonb (نطاق + صلاحيات)
--   2) profiles.pending     : حسابات "بانتظار الموافقة"
--   3) ترحيل المستخدمين الحاليين إلى صلاحيات مكافئة لأدوارهم
--   4) دوال has_scope(fid) و can_act(act)
--  ────────────────────────────────────────────────────────────
--  التشغيل: SQL Editor -> Run  (لا يغلق شيئًا — لا قفل على tenders)
--  ════════════════════════════════════════════════════════════

-- 1) الأعمدة الجديدة
alter table public.profiles add column if not exists permissions jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists pending boolean not null default false;

-- 2) ترحيل: الدور الحالي ← صلاحيات مكافئة (نفس السلوك الحالي بالضبط)
update public.profiles set permissions = '{"scope":"all","actions":{"create":true,"edit":true,"delete":true,"open":true,"logs":true,"accounts":true}}'::jsonb
  where role = 'super_admin';

update public.profiles set permissions = '{"scope":"own","actions":{"create":true,"edit":true,"delete":true,"open":true,"logs":true,"accounts":true}}'::jsonb
  where role = 'faculty_admin';

-- اللجان المركزية (بدون كلية) كانت ترى كل شيء — يبقى كذلك
update public.profiles set permissions = '{"scope":"all","actions":{"logs":true}}'::jsonb
  where role = 'committee' and faculty_id is null;
update public.profiles set permissions = '{"scope":"own","actions":{"logs":true}}'::jsonb
  where role = 'committee' and faculty_id is not null;

update public.profiles set permissions = '{"scope":"all","actions":{"open":true,"logs":true}}'::jsonb
  where role = 'opener' and faculty_id is null;
update public.profiles set permissions = '{"scope":"own","actions":{"open":true,"logs":true}}'::jsonb
  where role = 'opener' and faculty_id is not null;

update public.profiles set permissions = '{"scope":"own","actions":{}}'::jsonb
  where role not in ('super_admin','faculty_admin','committee','opener') or role is null;

-- 3) دوال الفحص (تُستدعى من سياسات RLS و triggers)
create or replace function public.has_scope(fid uuid) returns boolean
language sql stable security definer set search_path = public as
$$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active
      and (
        (p.permissions ->> 'scope') = 'all'
        or (
          (p.permissions ->> 'scope') = 'own'
          and (
            (fid is null and p.faculty_id is null)
            or (fid is not null and p.faculty_id = fid)
          )
        )
      )
  )
$$;

create or replace function public.can_act(act text) returns boolean
language sql stable security definer set search_path = public as
$$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active
      and coalesce(p.permissions ->> 'scope', 'none') <> 'none'
      and (p.permissions -> 'actions' ->> act) = 'true'
  )
$$;
