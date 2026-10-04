-- ============================================================
--  019: حقول إعلان الاستشارة (توليد الإعلان الثنائي اللغة)
--  - amount_da   : القيمة التقديرية بالدينار
--  - cd_price_da : سعر دفتر الشروط بالدينار
--  - title_fr    : العنوان بالفرنسية (للإعلان بالصفحة الفرنسية)
--  التشغيل: Supabase Dashboard -> SQL Editor -> الصق الكل -> Run
-- ============================================================

alter table public.tenders add column if not exists amount_da   numeric;
alter table public.tenders add column if not exists cd_price_da numeric;
alter table public.tenders add column if not exists title_fr    text;
