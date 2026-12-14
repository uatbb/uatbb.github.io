-- ============================================================
-- المشاهد يرى سجل التحميلات ومعلومات المُحمّلين في مكتبه فقط
-- (الصلاحية تُطبّق عبر سياسة RLS: can_act('logs') + has_scope(...))
-- ============================================================

update public.profiles
set permissions = jsonb_set(
  coalesce(permissions, '{}'::jsonb),
  '{actions,logs}',
  'true'::jsonb,
  true
)
where role = 'viewer';
