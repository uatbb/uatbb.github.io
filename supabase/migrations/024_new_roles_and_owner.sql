-- ============================================================
--  024: تفعيل صلاحيات owner + الأدوار الجديدة + الصفحات المرئية
--  ════════════════════════════════════════════════════════════
--  شغّل هذا الملف مرة واحدة من:
--  Supabase Dashboard -> SQL Editor -> New query -> Paste -> Run
-- ============================================================

-- 1) حسابك: super admin / المطور بكل الصلاحيات وجميع الصفحات
insert into public.profiles (id, email, full_name, role, faculty_id, is_active, pending, permissions)
select
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data ->> 'full_name', split_part(u.email, '@', 1)),
  'super_admin',
  null,
  true,
  false,
  '{"scope":"all","actions":{"create":true,"edit":true,"delete":true,"open":true,"logs":true,"accounts":true},"pages":{"dashboard":true,"create":true,"tenders":true,"opening":true,"accounts":true,"backup":true}}'::jsonb
from auth.users u
where lower(u.email) = 'binomohamza@gmail.com'
on conflict (id) do update
set
  role = 'super_admin',
  is_active = true,
  pending = false,
  permissions = '{"scope":"all","actions":{"create":true,"edit":true,"delete":true,"open":true,"logs":true,"accounts":true},"pages":{"dashboard":true,"create":true,"tenders":true,"opening":true,"accounts":true,"backup":true}}'::jsonb;

update public.profiles
set
  role = 'super_admin',
  is_active = true,
  pending = false,
  permissions = '{"scope":"all","actions":{"create":true,"edit":true,"delete":true,"open":true,"logs":true,"accounts":true},"pages":{"dashboard":true,"create":true,"tenders":true,"opening":true,"accounts":true,"backup":true}}'::jsonb
where lower(email) = 'binomohamza@gmail.com';

-- 2) توحيد الأسماء الفرنسية/العربية القديمة إلى أدوار واضحة
update public.profiles
set role = 'super_admin',
    permissions = '{"scope":"all","actions":{"create":true,"edit":true,"delete":true,"open":true,"logs":true,"accounts":true},"pages":{"dashboard":true,"create":true,"tenders":true,"opening":true,"accounts":true,"backup":true}}'::jsonb
where lower(trim(role)) in ('super admin', 'superadmin', 'developer', 'dev');

update public.profiles
set role = 'admin',
    permissions = '{"scope":"all","actions":{"create":true,"edit":true,"delete":true,"open":true,"logs":true,"accounts":true},"pages":{"dashboard":true,"create":true,"tenders":true,"opening":true,"accounts":true,"backup":true}}'::jsonb
where lower(trim(role)) in ('admin', 'manager')
  and lower(trim(role)) not in ('super admin', 'superadmin', 'developer', 'dev');

update public.profiles
set role = 'admin_rectora',
    permissions = '{"scope":"all","actions":{"create":true,"edit":true,"delete":true,"open":true,"logs":true,"accounts":false},"pages":{"dashboard":true,"create":true,"tenders":true,"opening":true,"accounts":false,"backup":true}}'::jsonb
where lower(trim(role)) in ('admin rectora', 'admin rectorat', 'rectorat', 'admin central', 'admin centrale');

update public.profiles
set role = 'faculty_admin',
    permissions = '{"scope":"own","actions":{"create":true,"edit":true,"delete":true,"open":true,"logs":true,"accounts":true},"pages":{"dashboard":true,"create":true,"tenders":true,"opening":true,"accounts":true,"backup":false}}'::jsonb
where lower(trim(role)) in ('admin faculte', 'admin faculté', 'admin faculty', 'faculty admin');

update public.profiles
set role = 'opener',
    permissions = '{"scope":"own","actions":{"create":false,"edit":false,"delete":false,"open":true,"logs":true,"accounts":false},"pages":{"dashboard":true,"create":false,"tenders":true,"opening":true,"accounts":false,"backup":false}}'::jsonb
where lower(trim(role)) in ('ouverture', 'opener', 'commission d''ouverture');

update public.profiles
set role = 'viewer',
    permissions = '{"scope":"own","actions":{"create":false,"edit":false,"delete":false,"open":false,"logs":false,"accounts":false},"pages":{"dashboard":true,"create":false,"tenders":true,"opening":false,"accounts":false,"backup":false}}'::jsonb
where lower(trim(role)) in ('lecture seule', 'viewer', 'view only');

-- 3) مزامنة الصلاحيات والصفحات حسب الدور
update public.profiles
set permissions = '{"scope":"all","actions":{"create":true,"edit":true,"delete":true,"open":true,"logs":true,"accounts":true},"pages":{"dashboard":true,"create":true,"tenders":true,"opening":true,"accounts":true,"backup":true}}'::jsonb
where role = 'super_admin';

update public.profiles
set permissions = '{"scope":"all","actions":{"create":true,"edit":true,"delete":true,"open":true,"logs":true,"accounts":true},"pages":{"dashboard":true,"create":true,"tenders":true,"opening":true,"accounts":true,"backup":true}}'::jsonb
where role = 'admin';

update public.profiles
set permissions = '{"scope":"all","actions":{"create":true,"edit":true,"delete":true,"open":true,"logs":true,"accounts":false},"pages":{"dashboard":true,"create":true,"tenders":true,"opening":true,"accounts":false,"backup":true}}'::jsonb
where role = 'admin_rectora';

update public.profiles
set permissions = '{"scope":"own","actions":{"create":true,"edit":true,"delete":true,"open":true,"logs":true,"accounts":true},"pages":{"dashboard":true,"create":true,"tenders":true,"opening":true,"accounts":true,"backup":false}}'::jsonb
where role = 'faculty_admin';

update public.profiles
set permissions = '{"scope":"own","actions":{"create":false,"edit":false,"delete":false,"open":true,"logs":true,"accounts":false},"pages":{"dashboard":true,"create":false,"tenders":true,"opening":true,"accounts":false,"backup":false}}'::jsonb
where role = 'opener';

update public.profiles
set permissions = '{"scope":"own","actions":{"create":false,"edit":false,"delete":false,"open":false,"logs":false,"accounts":false},"pages":{"dashboard":true,"create":false,"tenders":true,"opening":false,"accounts":false,"backup":false}}'::jsonb
where role = 'viewer';
