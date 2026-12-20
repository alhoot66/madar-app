-- 031: غياب الطلاب بالحصة (الحصة الأولى، الثانية، ...) بدل اليوم فقط.
-- جدول attendance اليومي يبقى كما هو للتقارير: يُحدَّث من أول حصة مرصودة في اليوم.
create table if not exists public.period_attendance (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  day date not null,
  period smallint not null check (period between 1 and 10),
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  recorded_by uuid default auth.uid(),
  recorded_at timestamptz not null default now(),
  unique (student_id, day, period)
);
create index if not exists period_attendance_school_day_idx on public.period_attendance (school_id, day);
alter table public.period_attendance enable row level security;

drop policy if exists period_attendance_read on public.period_attendance;
drop policy if exists period_attendance_insert on public.period_attendance;
drop policy if exists period_attendance_update on public.period_attendance;
drop policy if exists period_attendance_delete on public.period_attendance;
create policy period_attendance_read on public.period_attendance for select to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
create policy period_attendance_insert on public.period_attendance for insert to authenticated
  with check (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
create policy period_attendance_update on public.period_attendance for update to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id))
  with check (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
create policy period_attendance_delete on public.period_attendance for delete to authenticated
  using (school_id = (select public.my_school_id()) and public.is_school_manager());
