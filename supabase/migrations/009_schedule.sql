-- جدول الحصص الأسبوعي لكل معلم: خمسة أيام (أحد..خميس) وسبع حصص.
-- نفّذ هذا الملف بعد 008_delete_account.sql.
--
-- المعلم يرى ويعدّل جدوله فقط. المدير والوكيل يقرؤون جداول مدرستهم.

create table if not exists public.schedule_slots (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  teacher_id uuid not null,
  day smallint not null check (day between 0 and 4),      -- 0 = الأحد ... 4 = الخميس
  period smallint not null check (period between 1 and 7),
  class_id uuid not null,
  subject_id uuid,
  unique (teacher_id, day, period),
  foreign key (teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade,
  foreign key (class_id, school_id) references public.classes(id, school_id) on delete cascade,
  foreign key (subject_id, school_id) references public.subjects(id, school_id) on delete cascade
);
alter table public.schedule_slots enable row level security;

create policy schedule_read on public.schedule_slots for select to authenticated
  using (school_id = (select public.my_school_id())
         and (teacher_id = (select auth.uid()) or (select public.is_school_manager())));

-- الكتابة: صاحب الجدول فقط، وعلى فصل يصل إليه.
create policy schedule_insert on public.schedule_slots for insert to authenticated
  with check (school_id = (select public.my_school_id())
              and teacher_id = (select auth.uid())
              and public.can_access_class(class_id));
create policy schedule_update on public.schedule_slots for update to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()))
  with check (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid())
              and public.can_access_class(class_id));
create policy schedule_delete on public.schedule_slots for delete to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));
