-- إنشاء جدول حصص المدرسة تلقائيًا من قسم الإدارة.
-- نفّذ هذا الملف بعد 011_timetable.sql و 023. آمن للتكرار: يمكن تنفيذه أكثر من مرة.
--
-- بعد هذا الملف:
--   - لكل إسناد (معلم + فصل + مادة) عدد حصص أسبوعي يحدده المدير.
--   - كل حصة في الجدول تحفظ المادة أيضًا، لا الفصل فقط.
--   - المدير والوكيل يكتبون جدول المدرسة كاملًا ويعتمدونه دفعة واحدة،
--     فيظهر لكل معلم في «جدول حصصي» وشاشة «اليوم».
--   - المعلم ما زال يعدّل جدوله هو كما في 011.
--   - المدير يحجز حصصًا لمعلم (لا يُوضع فيها شيء)، مثل: الثلاثاء الأولى والثانية فقط.

-- 1) عدد الحصص الأسبوعية لكل إسناد
alter table public.teacher_assignments
  add column if not exists weekly_periods smallint not null default 0;
alter table public.teacher_assignments drop constraint if exists teacher_assignments_weekly_periods_check;
alter table public.teacher_assignments add constraint teacher_assignments_weekly_periods_check
  check (weekly_periods between 0 and 20);

drop policy if exists assignments_manager_update on public.teacher_assignments;
create policy assignments_manager_update on public.teacher_assignments for update to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()))
  with check (school_id = (select public.my_school_id()));

-- 2) المادة في الجدول (تُمسح من الحصة إن حُذفت المادة)
alter table public.timetable
  add column if not exists subject_id uuid references public.subjects(id) on delete set null;
create index if not exists timetable_school_class_idx on public.timetable (school_id, class_id, weekday, period);

-- 3) المدير والوكيل يكتبون جداول مدرستهم
drop policy if exists timetable_manager_insert on public.timetable;
create policy timetable_manager_insert on public.timetable for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
drop policy if exists timetable_manager_update on public.timetable;
create policy timetable_manager_update on public.timetable for update to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()))
  with check (school_id = (select public.my_school_id()));
drop policy if exists timetable_manager_delete on public.timetable;
create policy timetable_manager_delete on public.timetable for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));

-- 4) اعتماد جدول المدرسة كاملًا في خطوة واحدة: يمسح القديم ويكتب الجديد، أو لا يغيّر شيئًا.
--    p_rows: [{"teacher_id": "...", "class_id": "...", "subject_id": "...", "weekday": 0, "period": 1}, ...]
create or replace function public.save_school_timetable(p_rows jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_count integer;
begin
  if not public.is_school_manager() then
    raise exception 'اعتماد جدول المدرسة للمدير والوكيل فقط';
  end if;
  if jsonb_typeof(p_rows) <> 'array' then
    raise exception 'صيغة الجدول غير صحيحة';
  end if;

  if exists (select 1 from jsonb_to_recordset(p_rows) as r(class_id uuid, weekday smallint, period smallint)
              group by class_id, weekday, period having count(*) > 1) then
    raise exception 'في الجدول فصل عنده حصتان في الوقت نفسه';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_rows) as r(teacher_id uuid, weekday smallint, period smallint)
              group by teacher_id, weekday, period having count(*) > 1) then
    raise exception 'في الجدول معلم عنده حصتان في الوقت نفسه';
  end if;

  delete from public.timetable where school_id = v_school;
  insert into public.timetable (school_id, teacher_id, class_id, subject_id, weekday, period)
    select v_school, r.teacher_id, r.class_id, r.subject_id, r.weekday, r.period
      from jsonb_to_recordset(p_rows) as r(teacher_id uuid, class_id uuid, subject_id uuid, weekday smallint, period smallint);
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.save_school_timetable(jsonb) from public;
grant execute on function public.save_school_timetable(jsonb) to authenticated;

-- 5) حصص محجوزة للمعلم: لا يضع فيها الإنشاء التلقائي ولا النقل اليدوي حصصًا.
--    مثال: الأستاذ خالد يدرّس يوم الثلاثاء الحصتين الأولى والثانية فقط، فتُحجز بقية حصصه ذلك اليوم.
create table if not exists public.teacher_blocked_periods (
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null,
  weekday smallint not null check (weekday between 0 and 4),
  period smallint not null check (period between 1 and 9),
  primary key (teacher_id, weekday, period),
  foreign key (teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade
);
alter table public.teacher_blocked_periods enable row level security;
drop policy if exists teacher_blocked_read on public.teacher_blocked_periods;
create policy teacher_blocked_read on public.teacher_blocked_periods for select to authenticated
  using (school_id = (select public.my_school_id())
         and ((select public.is_school_manager()) or teacher_id = (select auth.uid())));
drop policy if exists teacher_blocked_manager_insert on public.teacher_blocked_periods;
create policy teacher_blocked_manager_insert on public.teacher_blocked_periods for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
drop policy if exists teacher_blocked_manager_delete on public.teacher_blocked_periods;
create policy teacher_blocked_manager_delete on public.teacher_blocked_periods for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
