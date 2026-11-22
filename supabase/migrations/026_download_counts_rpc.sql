-- ============================================================
-- عدد التحميلات لكل استشارة — للمشاهدين أيضاً
-- يُعيد أرقاماً فقط (لا أسماء، لا إيميلات، لا عناوين IP)
-- ============================================================

create or replace function public.tender_download_counts()
returns table (tender_id uuid, download_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select d.tender_id, count(*)::bigint
  from public.downloads d
  where public.has_scope(public.tender_faculty(d.tender_id))
  group by d.tender_id;
$$;

-- لا يمكن لأي طرف عام/مجهول استدعاء الدالة
revoke all on function public.tender_download_counts() from public, anon;
-- الموظفون المسجّلون فقط (بما فيهم المشاهد)
grant execute on function public.tender_download_counts() to authenticated;
