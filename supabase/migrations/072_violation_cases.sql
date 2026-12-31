-- 072: «حالات الموجه الطلابي»: إنهاء معالجة المخالفة المحالة للموجه، مع ملاحظته.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 029. آمن للتكرار، ولا يغيّر أي بيانات موجودة.
--   - الحالة مفتوحة ما لم يوجد لها صف هنا. إعادة فتحها = حذف الصف.
--   - جدول مستقل عن المخالفات لأن المعلم يقرأ مخالفات طلابه، وملاحظة الموجه للإدارة فقط.

create table if not exists public.violation_cases (
  violation_id uuid primary key references public.student_violations(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  note text check (note is null or char_length(note) <= 500),
  closed_by uuid default auth.uid(),
  closed_at timestamptz not null default now()
);
create index if not exists violation_cases_school_idx on public.violation_cases (school_id);
alter table public.violation_cases enable row level security;
revoke all on public.violation_cases from public, anon, authenticated;
grant select, delete on public.violation_cases to authenticated;
grant insert (violation_id, school_id, note) on public.violation_cases to authenticated; -- من أنهاها ومتى يكتبهما الخادم

drop policy if exists violation_cases_read on public.violation_cases;
create policy violation_cases_read on public.violation_cases for select to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
drop policy if exists violation_cases_insert on public.violation_cases;
create policy violation_cases_insert on public.violation_cases for insert to authenticated
  with check (
    school_id = (select public.my_school_id()) and (select public.is_school_manager())
    and exists (select 1 from public.student_violations v where v.id = violation_id and v.school_id = (select public.my_school_id()))
  );
drop policy if exists violation_cases_delete on public.violation_cases;
create policy violation_cases_delete on public.violation_cases for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
