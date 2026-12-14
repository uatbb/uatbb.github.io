-- ============================================================
--  027: إصلاحات حرجة للمشاريع المُشغَّلة بالفعل
--  ════════════════════════════════════════════════════════════
--  آمن إعادة تشغيله. يُصلح ما فات المشاريع التي نفّذت 014/018/023:
--   1) إلغاء FORCE RLS عن tenders/downloads (كان يُعطّل pg_cron)
--   2) تقييد قراءة operators بنطاق الموظف (بيانات المتعاملين)
--   3) مزامنة app_metadata.role مع الصلاحيات (سياسات التخزين 014)
--  التشغيل: Supabase Dashboard -> SQL Editor -> Run
--  بعده: يجب على المستخدمين إعادة تسجيل الدخول لتحديث الـ JWT.
-- ============================================================

-- 1) مهام pg_cron تعمل بصلاحية مالك الجدول؛ FORCE RLS يمنعها
alter table public.tenders no force row level security;
alter table public.downloads no force row level security;

-- 2)operators: لا تكفي صلاحية logs — لا بد من النطاق أيضًا
drop policy if exists "operators_select" on public.operators;
create policy "operators_select" on public.operators
  for select to authenticated
  using (public.can_act('logs') and public.has_scope(faculty_id));

-- 3) مزامنة الدور القديم في JWT مع الصلاحيات الدقيقة (storage RLS)
update auth.users u
set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb) || jsonb_build_object(
  'role', case
    when (p.permissions ->> 'scope') = 'all'
         and (p.permissions -> 'actions' ->> 'accounts') = 'true' then 'admin'
    when p.role in ('super_admin', 'admin', 'admin_rectora', 'faculty_admin') then 'admin'
    else 'viewer'
  end
)
from public.profiles p
where p.id = u.id;
