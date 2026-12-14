-- ============================================================
--  018b: الصلاحيات الدقيقة — سياسات RLS + حارس العمليات
--  ════════════════════════════════════════════════════════════
--  1) سياسات RLS على tenders / downloads بالصلاحيات الدقيقة
--  2) trigger يميّز "الفتح" عن "التعديل" (عمودًا بعمود)
--  ────────────────────────────────────────────────────────────
--  ⚠️ يُقفل جدول tenders لحظة تنفيذ trigger —
--     أغلق تبويبات uatbb.github.io أولًا ثم شغّل هذا الجزء مرة واحدة.
-- ============================================================

-- 1) حذف سياسات 017 القديمة (بأي اسم)
do $$
declare r record;
begin
  for r in select tablename, policyname from pg_policies
           where schemaname = 'public' and tablename in ('tenders','downloads') loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- 2) السياسات الجديدة
create policy "tenders_select" on public.tenders for select
  using (public.has_scope(faculty_id));
create policy "tenders_insert" on public.tenders for insert
  with check (public.can_act('create') and public.has_scope(faculty_id));
create policy "tenders_update" on public.tenders for update
  using (public.has_scope(faculty_id) and (public.can_act('edit') or public.can_act('open')))
  with check (public.has_scope(faculty_id) and (public.can_act('edit') or public.can_act('open')));
create policy "tenders_delete" on public.tenders for delete
  using (public.can_act('delete') and public.has_scope(faculty_id));

create policy "downloads_select" on public.downloads for select
  using (public.can_act('logs') and public.has_scope(public.tender_faculty(tender_id)));

-- 3) حارس العمليات: يميّز الفتح عن التعديل (يمنع حاملة "الفتح" من تعديل الحقول)
create or replace function public.tender_guard() returns trigger
language plpgsql security definer set search_path = public as
$$
declare
  r text;
  needs_open boolean;
  needs_edit boolean;
begin
  -- تجاوز: service_role (الدوال/النسخ الاحتياطي) أو غير JWT (SQL Editor)
  r := auth.role();
  if r is null or r = 'service_role' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if tg_op = 'INSERT' then
    if not (public.can_act('create') and public.has_scope(new.faculty_id)) then
      raise exception 'permission denied: create';
    end if;
    return new;

  elsif tg_op = 'UPDATE' then
    if not (public.has_scope(old.faculty_id) and public.has_scope(new.faculty_id)) then
      raise exception 'permission denied: scope';
    end if;
    needs_open := (new.status is distinct from old.status)
               or (new.opened_at is distinct from old.opened_at)
               or (new.opened_by is distinct from old.opened_by);
    needs_edit := (new.reference is distinct from old.reference)
               or (new.title is distinct from old.title)
               or (new.duration is distinct from old.duration)
               or (new.opening_date is distinct from old.opening_date)
               or (new.kind is distinct from old.kind)
               or (new.faculty_id is distinct from old.faculty_id)
               or (new.pdf_path is distinct from old.pdf_path)
               or (new.pdf_source is distinct from old.pdf_source)
               or (new.secure_link is distinct from old.secure_link);
    if needs_open and not public.can_act('open') then
      raise exception 'permission denied: open';
    end if;
    if needs_edit and not public.can_act('edit') then
      raise exception 'permission denied: edit';
    end if;
    return new;

  elsif tg_op = 'DELETE' then
    if not (public.can_act('delete') and public.has_scope(old.faculty_id)) then
      raise exception 'permission denied: delete';
    end if;
    return old;
  end if;
end
$$;

drop trigger if exists tender_guard_trg on public.tenders;
create trigger tender_guard_trg
  before insert or update or delete on public.tenders
  for each row execute function public.tender_guard();
