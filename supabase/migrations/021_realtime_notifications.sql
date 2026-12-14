-- ============================================================
--  021: تفعيل التحديث اللحظي (Realtime) للإشعارات
--  - downloads: تحميل جديد
--  - tenders: استشارة جديدة
--  التشغيل: Supabase Dashboard -> SQL Editor -> الصق الكل -> Run
-- ============================================================

do $$
begin
  begin
    alter publication supabase_realtime add table public.downloads;
  exception when others then
    -- إن كان الجدول مضافًا مسبقًا نتجاهل الخطأ
    null;
  end;

  begin
    alter publication supabase_realtime add table public.tenders;
  exception when others then
    null;
  end;
end $$;