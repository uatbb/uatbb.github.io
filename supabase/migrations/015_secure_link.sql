-- ============================================================
--  015: secure_link — روابط QR مشفّرة للاستشارات الجديدة
--  ════════════════════════════════════════════════════════════
--  يضيف لكل استشارة علامة «مشفّرة»:
--   - القديمة  (secure_link = false): رابط QR = ?c=<أرقام المرجع> (يبقى يعمل كما هو)
--   - الجديدة  (secure_link = true) : رابط QR = ?open=<UUID> — غير قابل للتخمين،
--                                     والمسار ?c= يُغلق عنها.
--  آمن على البيانات الحالية: القيمة الافتراضية false — لا يتأثر أي صف موجود.
--  (الاستشارة النشطة 05/2026 تبقى false = تعمل حتى تنتهي.)
--  ────────────────────────────────────────────────────────────
--  التشغيل: Supabase Dashboard -> SQL Editor -> Run
-- ============================================================

alter table public.tenders
  add column if not exists secure_link boolean not null default false;

drop view if exists public.tenders_public;
create view public.tenders_public as
  select id, reference, kind, title, duration, opening_date, status, opened_at, secure_link
  from public.tenders
  where status in ('published','opened');

grant select on public.tenders_public to anon, authenticated;
