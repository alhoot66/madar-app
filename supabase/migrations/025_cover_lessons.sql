-- حصص الانتظار: غياب المعلمين اليومي، وإسناد حصص الغائب إلى معلم متفرغ.
-- نفّذ هذا الملف بعد 024_school_timetable.sql. آمن للتكرار: يمكن تنفيذه أكثر من مرة.
--
-- بعد هذا الملف:
--   - المدير والوكيل يسجلون غياب المعلمين لكل يوم، ويسندون حصص الغائب (الانتظار).
--   - المعلم يرى حصص الانتظار المسندة إليه فقط، في شاشة «اليوم».
--   - لا يُسند معلم إلى حصتي انتظار في الوقت نفسه، ولا تُسند حصة الفصل مرتين.

-- 1) غياب المعلمين
create table if not exists public.teacher_absences (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null,
  day date not null,
  reason text check (reason is null or char_length(reason) <= 200),
  recorded_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (teacher_id, day),
  foreign key (teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade
);
create index if not exists teacher_absences_school_day_idx on public.teacher_absences (school_id, day);
alter table public.teacher_absences enable row level security;

drop policy if exists teacher_absences_read on public.teacher_absences;
create policy teacher_absences_read on public.teacher_absences for select to authenticated
  using (school_id = (select public.my_school_id())
         and ((select public.is_school_manager()) or teacher_id = (select auth.uid())));
drop policy if exists teacher_absences_manager_insert on public.teacher_absences;
create policy teacher_absences_manager_insert on public.teacher_absences for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
drop policy if exists teacher_absences_manager_update on public.teacher_absences;
create policy teacher_absences_manager_update on public.teacher_absences for update to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()))
  with check (school_id = (select public.my_school_id()));
drop policy if exists teacher_absences_manager_delete on public.teacher_absences;
create policy teacher_absences_manager_delete on public.teacher_absences for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));

-- 2) حصص الانتظار
create table if not exists public.cover_lessons (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  day date not null,
  period smallint not null check (period between 1 and 9),
  class_id uuid not null,
  absent_teacher_id uuid not null,
  cover_teacher_id uuid not null,
  subject_id uuid references public.subjects(id) on delete set null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (class_id, day, period),
  unique (cover_teacher_id, day, period),
  foreign key (class_id, school_id) references public.classes(id, school_id) on delete cascade,
  foreign key (absent_teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade,
  foreign key (cover_teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade
);
create index if not exists cover_lessons_school_day_idx on public.cover_lessons (school_id, day);
create index if not exists cover_lessons_cover_idx on public.cover_lessons (cover_teacher_id, day);
alter table public.cover_lessons enable row level security;

drop policy if exists cover_lessons_read on public.cover_lessons;
create policy cover_lessons_read on public.cover_lessons for select to authenticated
  using (school_id = (select public.my_school_id())
         and ((select public.is_school_manager()) or cover_teacher_id = (select auth.uid())));
drop policy if exists cover_lessons_manager_insert on public.cover_lessons;
create policy cover_lessons_manager_insert on public.cover_lessons for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
drop policy if exists cover_lessons_manager_delete on public.cover_lessons;
create policy cover_lessons_manager_delete on public.cover_lessons for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));

-- 3) حصص الانتظار للمعلم في يوم، مع اسم الفصل والمادة والمعلم الغائب
--    (المعلم لا يقرأ الفصول غير المسندة إليه، فنعطيه الأسماء فقط من هنا).
create or replace function public.my_cover_lessons(p_day date)
returns table (period smallint, class_name text, subject_name text, absent_name text)
language sql stable security definer set search_path = '' as $$
  select cl.period, c.name::text, s.name::text, p.full_name::text
    from public.cover_lessons cl
    join public.classes c on c.id = cl.class_id
    left join public.subjects s on s.id = cl.subject_id
    left join public.profiles p on p.user_id = cl.absent_teacher_id
   where cl.cover_teacher_id = (select auth.uid())
     and cl.school_id = public.my_school_id()
     and cl.day = p_day
   order by cl.period
$$;
revoke all on function public.my_cover_lessons(date) from public;
grant execute on function public.my_cover_lessons(date) to authenticated;
