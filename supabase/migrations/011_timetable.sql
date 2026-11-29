-- جدول حصص المعلم: يوم + رقم الحصة -> الفصل.
-- نفّذ هذا الملف بعد 010_attendance_reason.sql.
--
--   - كل معلم يكتب جدوله هو فقط، وفي الفصول التي يصل إليها فقط.
--   - المدير والوكيل يقرؤون كل الجداول، ولا يعدّلونها.
--   - weekday: 0 = الأحد ... 4 = الخميس. period: 1 إلى 9.

create table if not exists public.timetable (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null,
  class_id uuid not null,
  weekday smallint not null check (weekday between 0 and 4),
  period smallint not null check (period between 1 and 9),
  unique (teacher_id, weekday, period),
  foreign key (teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade,
  foreign key (class_id, school_id) references public.classes(id, school_id) on delete cascade
);
create index if not exists timetable_teacher_idx on public.timetable (teacher_id);
alter table public.timetable enable row level security;

create policy timetable_read on public.timetable for select to authenticated
  using (school_id = (select public.my_school_id())
         and (teacher_id = (select auth.uid()) or (select public.is_school_manager())));
create policy timetable_insert on public.timetable for insert to authenticated
  with check (school_id = (select public.my_school_id())
              and teacher_id = (select auth.uid())
              and public.can_access_class(class_id));
create policy timetable_update on public.timetable for update to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()))
  with check (school_id = (select public.my_school_id())
              and teacher_id = (select auth.uid())
              and public.can_access_class(class_id));
create policy timetable_delete on public.timetable for delete to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));
