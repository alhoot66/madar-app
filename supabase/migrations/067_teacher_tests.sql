-- 067: إعداد الاختبارات: ورقة الاختبار التشخيصي والفتري والنهائي التي يكتبها المعلم.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 066. آمن للتكرار، ولا يحذف أي بيانات.
--
-- الاختبار سرّي: لا يقرؤه ولا يعدّله إلا المعلم الذي كتبه، ولا تراه الإدارة ولا بقية المعلمين.

create table if not exists public.teacher_tests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null default auth.uid() references public.profiles(user_id) on delete cascade,
  kind text not null check (kind in ('diagnostic', 'periodic', 'final')),
  subject text not null default '' check (char_length(subject) <= 80),
  grade text not null default '' check (char_length(grade) <= 80),
  school_year smallint not null check (school_year between 1440 and 1500),
  term smallint not null check (term between 1 and 3),
  test_day date,
  minutes smallint check (minutes between 5 and 300),
  note text not null default '' check (char_length(note) <= 500),
  questions jsonb not null default '[]'::jsonb
    check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 100 and char_length(questions::text) <= 200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists teacher_tests_teacher_idx on public.teacher_tests (teacher_id, updated_at desc);
create index if not exists teacher_tests_school_idx on public.teacher_tests (school_id);
alter table public.teacher_tests enable row level security;

drop policy if exists teacher_tests_read on public.teacher_tests;
create policy teacher_tests_read on public.teacher_tests for select to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));
drop policy if exists teacher_tests_insert on public.teacher_tests;
create policy teacher_tests_insert on public.teacher_tests for insert to authenticated
  with check (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));
drop policy if exists teacher_tests_update on public.teacher_tests;
create policy teacher_tests_update on public.teacher_tests for update to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()))
  with check (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));
drop policy if exists teacher_tests_delete on public.teacher_tests;
create policy teacher_tests_delete on public.teacher_tests for delete to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));

revoke all on public.teacher_tests from anon, authenticated;
grant select, insert, update, delete on public.teacher_tests to authenticated;

notify pgrst, 'reload schema';
