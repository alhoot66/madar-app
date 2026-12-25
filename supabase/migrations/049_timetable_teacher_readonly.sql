-- 049: تعديل جدول الحصص واعتماده للمدير فقط.
-- نفّذ هذا الملف بعد 048. آمن للتكرار، ولا يحذف أي بيانات.
--
-- المعلم والوكيل والمرشد يقرؤون الجدول كما كان، ولا يكتبون فيه.
-- سياسات كتابة المعلم من 011 تُحذف.
-- سياسات الكتابة من 024 كانت تسمح للمدير والوكيل والمرشد عبر is_school_manager()،
-- فتصير للمدير (role = admin) فقط.
-- عدد الحصص الأسبوعية والحصص المحجوزة تحرّك الجدول، فتعديلها للمدير فقط.
-- صلاحيات الوكيل خارج الجدول لا تتغير. حصص الانتظار (025) تقرأ الجدول ولا تكتب فيه.

create or replace function public.is_school_principal() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
     where user_id = (select auth.uid()) and active and role = 'admin'
  )
$$;
revoke all on function public.is_school_principal() from public;
grant execute on function public.is_school_principal() to authenticated;

drop policy if exists timetable_insert on public.timetable;
drop policy if exists timetable_update on public.timetable;
drop policy if exists timetable_delete on public.timetable;

drop policy if exists timetable_manager_insert on public.timetable;
create policy timetable_manager_insert on public.timetable for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_principal()));
drop policy if exists timetable_manager_update on public.timetable;
create policy timetable_manager_update on public.timetable for update to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_principal()))
  with check (school_id = (select public.my_school_id()));
drop policy if exists timetable_manager_delete on public.timetable;
create policy timetable_manager_delete on public.timetable for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_principal()));

drop policy if exists teacher_blocked_manager_insert on public.teacher_blocked_periods;
create policy teacher_blocked_manager_insert on public.teacher_blocked_periods for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_principal()));
drop policy if exists teacher_blocked_manager_delete on public.teacher_blocked_periods;
create policy teacher_blocked_manager_delete on public.teacher_blocked_periods for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_principal()));

-- الوكيل يبقى يعدّل الإسناد نفسه. تغيير عدد الحصص الأسبوعية للمدير فقط.
create or replace function public.guard_weekly_periods() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.weekly_periods is distinct from old.weekly_periods and not public.is_school_principal() then
    raise exception 'تعديل عدد الحصص الأسبوعية لمدير المدرسة فقط';
  end if;
  return new;
end $$;
drop trigger if exists guard_weekly_periods on public.teacher_assignments;
create trigger guard_weekly_periods
  before update on public.teacher_assignments
  for each row execute function public.guard_weekly_periods();

create or replace function public.save_school_timetable(p_rows jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_count integer;
begin
  if not public.is_school_principal() then
    raise exception 'اعتماد جدول المدرسة لمدير المدرسة فقط';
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
