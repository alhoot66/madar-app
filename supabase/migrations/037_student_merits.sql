-- 037: «السلوك المتميز» حسب قواعد السلوك والمواظبة 1447هـ (درجات تُكتسب حتى 20 من درجة السلوك).
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 029_student_violations.sql. آمن للتكرار.
--   - المدير والوكيل والمعلم يسجلون سلوكًا متميزًا لطلاب مدرستهم.
--   - المدير والوكيل يحذفون، وكذلك من سجّله.

create table if not exists public.student_merits (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  merit text not null check (char_length(merit) <= 300),
  points smallint not null check (points between 1 and 6),
  day date not null,
  notes text check (notes is null or char_length(notes) <= 500),
  recorded_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists student_merits_school_day_idx on public.student_merits (school_id, day desc);
create index if not exists student_merits_student_idx on public.student_merits (student_id);
alter table public.student_merits enable row level security;

drop policy if exists student_merits_read on public.student_merits;
create policy student_merits_read on public.student_merits for select to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
drop policy if exists student_merits_insert on public.student_merits;
create policy student_merits_insert on public.student_merits for insert to authenticated
  with check (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
drop policy if exists student_merits_delete on public.student_merits;
create policy student_merits_delete on public.student_merits for delete to authenticated
  using (school_id = (select public.my_school_id()) and ((select public.is_school_manager()) or recorded_by = auth.uid()));
