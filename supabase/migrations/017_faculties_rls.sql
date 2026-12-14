-- ============================================================
--  017: RBAC — الصلاحيات حسب الدور والكلية
--  ════════════════════════════════════════════════════════════
--  يعيد تعريف سياسات RLS على tenders و downloads بحيث:
--   - كل موظف يرى/يدير نطاق كليته فقط.
--   - «المركزي» (faculty_id=null) والإداري الجامعي (super_admin) يرى الكل.
--   - صفحة التحميل العامة (عبر tenders_public) لا تتأثر (force_rls=false).
--  آمن: يعيد إنشاء سياسات معروفة (يحذف القديم ديناميكيًا).
--  ────────────────────────────────────────────────────────────
--  التشغيل: أغلق تبويبات uatbb.github.io ثم SQL Editor -> Run (مرة واحدة)
-- ============================================================

-- 1) دوال مساعدة (security definer — تقرأ profiles بصاحب الدالة)
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.profiles where id = auth.uid() and is_active) $$;

create or replace function public.can_see_fid(fid uuid) returns boolean
language sql stable security definer set search_path = public as
$$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active
      and ( p.role = 'super_admin' or p.faculty_id is null
            or (fid is not null and p.faculty_id = fid) )
  )
$$;

create or replace function public.can_write_fid(fid uuid) returns boolean
language sql stable security definer set search_path = public as
$$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active
      and p.role in ('super_admin','faculty_admin')
      and ( p.role = 'super_admin' or p.faculty_id is null
            or (fid is not null and p.faculty_id = fid) )
  )
$$;

create or replace function public.can_update_fid(fid uuid) returns boolean
language sql stable security definer set search_path = public as
$$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active
      and p.role in ('super_admin','faculty_admin','opener')
      and ( p.role = 'super_admin' or p.faculty_id is null
            or (fid is not null and p.faculty_id = fid) )
  )
$$;

-- كلية استشارة معينة (security definer — تتجاوز RLS لتجنّب التداخل)
create or replace function public.tender_faculty(tid uuid) returns uuid
language sql stable security definer set search_path = public as
$$ select faculty_id from public.tenders where id = tid $$;

-- 2) حذف كل السياسات الحالية على tenders (بأي اسم)
do $$
declare r record;
begin
  for r in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'tenders' loop
    execute format('drop policy if exists %I on public.tenders', r.policyname);
  end loop;
end $$;

-- 3) سياسات tenders الجديدة (الدور + الكلية)
create policy "tenders_select" on public.tenders for select
  using (public.is_staff() and public.can_see_fid(faculty_id));
create policy "tenders_insert" on public.tenders for insert
  with check (public.can_write_fid(faculty_id));
create policy "tenders_update" on public.tenders for update
  using (public.can_update_fid(faculty_id))
  with check (public.can_update_fid(faculty_id));
create policy "tenders_delete" on public.tenders for delete
  using (public.can_write_fid(faculty_id));

-- 4) حذف كل السياسات الحالية على downloads
do $$
declare r record;
begin
  for r in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'downloads' loop
    execute format('drop policy if exists %I on public.downloads', r.policyname);
  end loop;
end $$;

-- 5) سياسة downloads: قراءة للموظفين حسب كلية الاستشارة المرتبطة
create policy "downloads_select" on public.downloads for select
  using (public.is_staff() and public.can_see_fid(public.tender_faculty(tender_id)));
