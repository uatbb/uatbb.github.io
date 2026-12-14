-- ============================================================
--  028: إضافة مبلغ دفتر الشروط (fee) إلى الاستشارات
--  - يضيف عمود fee (numeric) إلى جدول tenders
--  - يحديث العرض العام tenders_public ليشمل المبلغ
--  التشغيل: Supabase Dashboard -> SQL Editor -> الصق الكل -> Run
-- ============================================================

alter table public.tenders
  add column if not exists fee numeric;

drop view if exists public.tenders_public;

create view public.tenders_public as
  select t.id,
         t.reference,
         t.kind,
         t.title,
         t.title_fr,
         t.duration,
         t.fee,
         t.opening_date,
         t.status,
         t.opened_at,
         t.secure_link,
         t.faculty_id,
         f.name_ar as faculty_name,
         f.name_fr as faculty_name_fr,
         f.color   as faculty_color,
         f.icon    as faculty_icon
  from public.tenders t
  left join public.faculties f on f.id = t.faculty_id
  where t.status in ('published', 'opened');

grant select on public.tenders_public to anon, authenticated;

-- ملاحظة: لا توجد بيانات سابقة، لذلك لا حاجة لتعبئة valores افتراضية.
