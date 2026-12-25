-- 046: رقم هوية المعلم/المعلمة، ظاهر للمدير فقط.
-- نفّذه بعد 045. آمن للتكرار.
--
--   - عمود اختياري على profiles، فريد داخل المدرسة.
--   - المعلمون لا يقرؤون العمود (صلاحية العمود + دوال المدير).
--   - عند ربط سجل بالاسم بحساب، ينتقل رقم الهوية مع الإسناد.

alter table public.profiles add column if not exists national_id text;

alter table public.profiles drop constraint if exists profiles_national_id_format;
alter table public.profiles add constraint profiles_national_id_format
  check (national_id is null or national_id ~ '^[12][0-9]{9}$');

create unique index if not exists profiles_school_national_id_uidx
  on public.profiles (school_id, national_id)
  where national_id is not null;

-- إخفاء العمود عن واجهة الجداول: حتى select('*') لا يعيده للمعلم ولا للمدير.
revoke select (national_id) on public.profiles from public, anon, authenticated;
revoke insert (national_id) on public.profiles from public, anon, authenticated;
revoke update (national_id) on public.profiles from public, anon, authenticated;

-- المدير يقرأ أرقام الهوية في مدرسته.
create or replace function public.teacher_national_ids()
returns table(user_id uuid, national_id text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_school_admin() then
    raise exception 'هذه العملية للمدير فقط';
  end if;
  return query
    select p.user_id, p.national_id
      from public.profiles p
     where p.school_id = public.my_school_id()
       and p.national_id is not null;
end $$;
revoke all on function public.teacher_national_ids() from public;
grant execute on function public.teacher_national_ids() to authenticated;

-- حفظ رقم الهوية بعد إضافة المعلم. القيمة الفارغة تمسح الرقم.
create or replace function public.set_teacher_national_id(p_user_id uuid, p_national_id text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_id text := nullif(trim(coalesce(p_national_id, '')), '');
begin
  if not public.is_school_admin() then
    raise exception 'هذه العملية للمدير فقط';
  end if;
  if not exists (select 1 from public.profiles where user_id = p_user_id and school_id = v_school) then
    raise exception 'المعلم غير موجود في مدرستك';
  end if;
  if v_id is not null and v_id !~ '^[12][0-9]{9}$' then
    raise exception 'رقم الهوية يجب أن يكون 10 أرقام ويبدأ بـ 1 أو 2';
  end if;
  if v_id is not null and exists (
    select 1 from public.profiles
     where school_id = v_school and national_id = v_id and user_id <> p_user_id
  ) then
    raise exception 'رقم الهوية مسجّل لمعلم آخر في المدرسة';
  end if;
  update public.profiles set national_id = v_id where user_id = p_user_id and school_id = v_school;
end $$;
revoke all on function public.set_teacher_national_id(uuid, text) from public;
grant execute on function public.set_teacher_national_id(uuid, text) to authenticated;

-- عند نقل السجل المؤقت إلى الحساب: انقل رقم الهوية إن لم يكن للحساب رقم.
create or replace function public.madar_move_teacher(p_from uuid, p_to uuid, p_school uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  delete from public.teacher_assignments a
   where a.teacher_id = p_from
     and exists (select 1 from public.teacher_assignments b
                  where b.teacher_id = p_to and b.class_id = a.class_id and b.subject_id = a.subject_id);
  for r in
    select c.conrelid::regclass as tbl, att.attname as col
      from pg_constraint c
      join pg_attribute att on att.attrelid = c.conrelid and att.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid = 'public.profiles'::regclass
       and c.conrelid <> 'public.profiles'::regclass
  loop
    begin
      execute format('update %s set %I = $1 where %I = $2', r.tbl, r.col, r.col) using p_to, p_from;
    exception when unique_violation then
      raise exception 'للمعلم حصص في الجدول نفسه تتعارض مع حصص الاسم المؤقت (%). احذف الجدول القديم أولًا ثم أعد المحاولة', r.tbl;
    end;
  end loop;
  update public.profiles dest
     set national_id = src.national_id
    from public.profiles src
   where dest.user_id = p_to
     and src.user_id = p_from
     and dest.school_id = p_school
     and src.school_id = p_school
     and dest.national_id is null
     and src.national_id is not null;
  delete from public.profiles where user_id = p_from and school_id = p_school and no_account;
end $$;
revoke all on function public.madar_move_teacher(uuid, uuid, uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';
