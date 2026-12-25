-- 041: معلمون بالاسم فقط (بدون حساب ولا رمز دعوة) ليُبنى بهم التوزيع وجدول الحصص.
-- نفّذه بعد 040 (وهو ضمن madar-principal-all.sql). آمن للتكرار.
--
-- الفكرة: يُضاف المعلم في profiles بمعرّف عشوائي وعلامة no_account، فيظهر في «توزيع الفصول والمواد»
-- وفي «جدول المعلمين» مثل أي معلم. وحين ينضم المعلم لاحقًا بحسابه (رمز دعوة أو «إنشاء الحساب»)
-- وبالاسم نفسه، يُنقل إليه إسناده وجدوله تلقائيًا ويُحذف السجل المؤقت. ويمكن للمدير الربط يدويًا إن اختلف الاسم.

-- 1) profiles لم تعد مشروطة بوجود حساب دخول. حذف الحساب ما زال يحذف ملفه (بالمشغّل أدناه).
do $$
declare r record;
begin
  for r in select conname from pg_constraint
            where conrelid = 'public.profiles'::regclass and contype = 'f'
              and confrelid = 'auth.users'::regclass loop
    execute format('alter table public.profiles drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.profiles add column if not exists no_account boolean not null default false;

create or replace function public.on_auth_user_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.profiles where user_id = old.id;
  return old;
end $$;
drop trigger if exists madar_auth_user_deleted on auth.users;
create trigger madar_auth_user_deleted after delete on auth.users
  for each row execute function public.on_auth_user_deleted();

-- 2) توحيد الاسم للمقارنة: المسافات، والهمزات، والتاء المربوطة، والألف المقصورة.
create or replace function public.madar_norm_name(p text) returns text
language sql immutable set search_path = '' as $$
  select translate(regexp_replace(trim(coalesce(p, '')), '\s+', ' ', 'g'), 'أإآةى', 'اااهي')
$$;

-- 3) إضافة معلمين بالاسم (اسم في كل سطر). يتجاهل الأسماء الموجودة. يعيد عدد من أُضيف.
create or replace function public.add_teacher_records(p_names text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_name text;
  v_n int := 0;
begin
  if not public.is_school_manager() then raise exception 'هذه العملية لإدارة المدرسة فقط'; end if;
  if coalesce(array_length(p_names, 1), 0) > 200 then raise exception 'الأسماء كثيرة. أضفها على دفعات'; end if;
  foreach v_name in array coalesce(p_names, '{}') loop
    v_name := regexp_replace(trim(coalesce(v_name, '')), '\s+', ' ', 'g');
    continue when v_name = '' or length(v_name) > 120;
    continue when exists (select 1 from public.profiles
                           where school_id = v_school and public.madar_norm_name(full_name) = public.madar_norm_name(v_name));
    insert into public.profiles(user_id, school_id, full_name, role, no_account)
    values (gen_random_uuid(), v_school, v_name, 'teacher', true);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke all on function public.add_teacher_records(text[]) from public;
grant execute on function public.add_teacher_records(text[]) to authenticated;

-- 4) نقل كل ما يخص السجل المؤقت (إسناد، جدول، حصص محجوزة، انتظار...) إلى حساب المعلم، ثم حذف السجل.
--    يمر على كل جدول له مفتاح أجنبي إلى profiles، فلا يُنسى جدول يُضاف لاحقًا.
create or replace function public.madar_move_teacher(p_from uuid, p_to uuid, p_school uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  -- إسناد مكرر عند الطرفين: نبقي نسخة الحساب.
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
  delete from public.profiles where user_id = p_from and school_id = p_school and no_account;
end $$;
revoke all on function public.madar_move_teacher(uuid, uuid, uuid) from public;

-- 5) الربط اليدوي من صفحة «توزيع الفصول والمواد» (حين يختلف الاسم المكتوب عن اسم الحساب).
create or replace function public.link_teacher_record(p_record uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_school uuid := public.my_school_id();
begin
  if not public.is_school_manager() then raise exception 'هذه العملية لإدارة المدرسة فقط'; end if;
  if not exists (select 1 from public.profiles where user_id = p_record and school_id = v_school and no_account) then
    raise exception 'الاسم غير موجود في مدرستك';
  end if;
  if not exists (select 1 from public.profiles where user_id = p_user and school_id = v_school and not no_account) then
    raise exception 'الحساب غير موجود في مدرستك';
  end if;
  perform public.madar_move_teacher(p_record, p_user, v_school);
end $$;
revoke all on function public.link_teacher_record(uuid, uuid) from public;
grant execute on function public.link_teacher_record(uuid, uuid) to authenticated;

-- 6) الربط التلقائي: عند انضمام معلم بحساب، إن وُجد اسم مؤقت مطابق في مدرسته يُنقل إليه.
create or replace function public.on_profile_joined() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_from uuid;
begin
  if new.no_account then return new; end if;
  select user_id into v_from from public.profiles
   where school_id = new.school_id and no_account and user_id <> new.user_id
     and public.madar_norm_name(full_name) = public.madar_norm_name(new.full_name)
   order by created_at limit 1;
  if v_from is not null then
    perform public.madar_move_teacher(v_from, new.user_id, new.school_id);
  end if;
  return new;
end $$;
drop trigger if exists madar_profile_joined on public.profiles;
create trigger madar_profile_joined after insert on public.profiles
  for each row execute function public.on_profile_joined();
