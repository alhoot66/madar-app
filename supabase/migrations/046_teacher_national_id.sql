-- 046: رقم هوية المعلم/المعلمة، ظاهر للمدير فقط.
-- نفّذه بعد 045. آمن للتكرار، وينظّف النسخة الأولى من هذا الملف إن كانت قد نُفّذت.
--
--   - جدول مستقل بلا أي صلاحية قراءة أو كتابة مباشرة، ولا يصل إليه إلا المدير عبر الدالتين أدناه.
--     (كان الرقم عمودًا في profiles، وسحب صلاحية عمود واحد لا أثر له ما دام للجدول كله صلاحية قراءة،
--      فكان سيظهر لكل من يستطيع قراءة صف المعلم.)
--   - الرقم فريد داخل المدرسة، ويُحذف مع المعلم.
--   - عند ربط سجل بالاسم بحساب، ينتقل رقم الهوية مع الإسناد.

create table if not exists public.teacher_identity (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  national_id text not null check (national_id ~ '^[12][0-9]{9}$'),
  unique (school_id, national_id)
);
-- بلا سياسات عمدًا: لا يقرأ الجدول أحد مباشرة.
alter table public.teacher_identity enable row level security;
revoke all on public.teacher_identity from public, anon, authenticated;

-- النسخة الأولى وضعت الرقم في profiles: ننقله ثم نحذف العمود.
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'profiles' and column_name = 'national_id') then
    execute 'insert into public.teacher_identity (user_id, school_id, national_id)
             select user_id, school_id, national_id from public.profiles where national_id is not null
             on conflict do nothing';
    execute 'alter table public.profiles drop column national_id';
  end if;
end $$;

-- المدير يقرأ أرقام الهوية في مدرسته.
create or replace function public.teacher_national_ids()
returns table(user_id uuid, national_id text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_school_admin() then
    raise exception 'هذه العملية للمدير فقط';
  end if;
  return query
    select t.user_id, t.national_id
      from public.teacher_identity t
     where t.school_id = public.my_school_id();
end $$;
revoke all on function public.teacher_national_ids() from public, anon;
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
    select 1 from public.teacher_identity
     where school_id = v_school and national_id = v_id and user_id <> p_user_id
  ) then
    raise exception 'رقم الهوية مسجّل لمعلم آخر في المدرسة';
  end if;
  if v_id is null then
    delete from public.teacher_identity where user_id = p_user_id;
  else
    insert into public.teacher_identity (user_id, school_id, national_id) values (p_user_id, v_school, v_id)
    on conflict (user_id) do update set national_id = excluded.national_id, school_id = excluded.school_id;
  end if;
end $$;
revoke all on function public.set_teacher_national_id(uuid, text) from public, anon;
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
  -- رقم الهوية: نبقي رقم الحساب إن كان له رقم، وإلا تنقله الحلقة أدناه مع بقية الجداول.
  delete from public.teacher_identity
   where user_id = p_from and exists (select 1 from public.teacher_identity where user_id = p_to);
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
  delete from public.profiles where user_id = p_from and school_id = p_school and no_account;
end $$;
revoke all on function public.madar_move_teacher(uuid, uuid, uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';
