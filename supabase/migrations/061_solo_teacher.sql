-- 061: معلم بلا مدرسة: يسجّل وحده في «مدار للمعلمين» ويضيف فصوله وطلابه بنفسه.
-- نفّذه بعد 060. آمن للتكرار، ولا يغيّر أي مدرسة أو حساب موجود.
-- على القاعدة الحالية التي فيها 062 و064: نفّذ 061 كما هو؛ لا يعيد فتح تسجيل المدارس ولا يغيّر صلاحيات الفصول.
--   1) له مساحة خاصة (صف في schools بعلامة solo) هو صاحبها الوحيد، فتعزله سياسات المدارس نفسها عن غيره.
--   2) لا تظهر مساحته في البحث عن المدارس، ولا يمكن لأحد طلب الانضمام إليها.
--   3) يبدأ بفصل تجريبي بأسماء غير حقيقية، يحذفه متى شاء.
--   4) دوره في القاعدة admin حتى يدير فصوله، لكن مساحته ليست مدرسة: لا روابط انضمام ولا أعضاء إضافيون.

alter table public.schools add column if not exists solo boolean not null default false;

-- لا تُحوَّل مدرسة قائمة إلى مساحة تجريبية، ولا العكس.
create or replace function public.schools_solo_immutable() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.solo is distinct from new.solo then
    raise exception 'لا يمكن تغيير نوع المساحة';
  end if;
  return new;
end $$;
revoke all on function public.schools_solo_immutable() from public, anon, authenticated;
drop trigger if exists schools_solo_immutable on public.schools;
create trigger schools_solo_immutable before update on public.schools
  for each row execute function public.schools_solo_immutable();

create or replace function public.register_solo(p_full_name text, p_type text default 'boys') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := regexp_replace(trim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
  v_girls boolean := p_type = 'girls';
  v_school uuid;
  v_class uuid;
begin
  if not exists (select 1 from auth.users where id = v_uid and coalesce(email, '') <> '') then raise exception 'سجّل بالبريد وكلمة المرور أولًا'; end if;
  if exists (select 1 from public.profiles where user_id = v_uid) then raise exception 'هذا الحساب مسجّل من قبل. ادخل به من صفحة الدخول'; end if;
  if length(v_name) not between 3 and 120 then raise exception 'اكتب اسمك'; end if;
  if p_type is null or p_type not in ('boys', 'girls') then raise exception 'اختر بنين أو بنات'; end if;
  insert into public.schools(name, school_type, solo) values ('فصول ' || v_name, p_type, true) returning id into v_school;
  insert into public.profiles(user_id, school_id, full_name, role) values (v_uid, v_school, v_name, 'admin');
  delete from public.staff_signups where user_id = v_uid;
  insert into public.classes(school_id, name, stage) values (v_school, 'فصل تجريبي', 'ابتدائي') returning id into v_class;
  insert into public.students(school_id, class_id, full_name)
  select v_school, v_class, case when v_girls then 'طالبة تجريبية ' else 'طالب تجريبي ' end || lpad(n::text, 2, '0') from generate_series(1, 12) n;
  return v_school;
end $$;
revoke all on function public.register_solo(text, text) from public, anon;
grant execute on function public.register_solo(text, text) to authenticated;

-- البحث كما في 059، مع إخفاء مساحات التجربة.
create or replace function public.search_schools(p_query text) returns table(id uuid, name text, school_type text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.school_type::text from public.schools s
   where not s.solo
     and length(public.madar_norm_name(p_query)) >= 3
     and position(public.madar_norm_name(p_query) in public.madar_norm_name(s.name)) > 0
   order by s.name limit 8
$$;
revoke all on function public.search_schools(text) from public;
grant execute on function public.search_schools(text) to anon, authenticated;

-- طلب التسجيل باسم المدرسة (060) يرفض المساحة التجريبية حتى لو عُرف رقمها.
create or replace function public.request_staff_signup(p_school uuid, p_full_name text, p_role text, p_stage text default null, p_duty text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := regexp_replace(trim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
begin
  if not exists (select 1 from auth.users where id = v_uid and coalesce(email, '') <> '') then raise exception 'سجّل بالبريد وكلمة المرور أولًا'; end if;
  if exists (select 1 from public.profiles where user_id = v_uid) then return public.my_staff_signup(); end if;
  if length(v_name) not between 5 and 120 then raise exception 'اكتب الاسم الكامل'; end if;
  if p_role is null or p_role not in ('teacher', 'deputy', 'counselor') then raise exception 'اختر نوع الحساب'; end if;
  if not exists (select 1 from public.schools where id = p_school and not solo) then raise exception 'اختر المدرسة من القائمة'; end if;
  if (select count(*) from public.staff_signups where school_id = p_school and status = 'pending' and user_id <> v_uid) >= 100 then
    raise exception 'الطلبات المعلقة كثيرة. تواصل مع إدارة المدرسة';
  end if;
  delete from public.staff_signups where user_id = v_uid;
  insert into public.staff_signups(user_id, school_id, full_name, role, stage, duty, num)
  values (v_uid, p_school, v_name, p_role, case when p_role <> 'teacher' then nullif(p_stage, '') end, nullif(p_duty, ''), 100 + floor(random() * 900)::int);
  return public.my_staff_signup();
end $$;
revoke all on function public.request_staff_signup(uuid, text, text, text, text) from public, anon;
grant execute on function public.request_staff_signup(uuid, text, text, text, text) to authenticated;

create or replace function public.staff_signup_not_solo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.schools where id = new.school_id and solo) then raise exception 'اختر المدرسة من القائمة'; end if;
  return new;
end $$;
revoke all on function public.staff_signup_not_solo() from public, anon, authenticated;
drop trigger if exists staff_signup_not_solo on public.staff_signups;
create trigger staff_signup_not_solo before insert or update on public.staff_signups
  for each row execute function public.staff_signup_not_solo();

-- المساحة التجريبية لصاحبها وحده: لا يُضاف معلم أو وكيل أو اسم بلا حساب.
create or replace function public.profiles_solo_single_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.schools where id = new.school_id and solo)
     and exists (select 1 from public.profiles where school_id = new.school_id and user_id is distinct from new.user_id) then
    raise exception 'هذه المساحة لمعلم واحد فقط';
  end if;
  return new;
end $$;
revoke all on function public.profiles_solo_single_owner() from public, anon, authenticated;
drop trigger if exists profiles_solo_single_owner on public.profiles;
create trigger profiles_solo_single_owner before insert on public.profiles
  for each row execute function public.profiles_solo_single_owner();

-- روابط الانضمام لا تُنشأ لمساحة تجريبية، حتى لو استُدعيت دوال المدير مباشرة.
create or replace function public.solo_blocks_school_link() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.schools where id = new.school_id and solo) then
    raise exception 'هذه المساحة لمعلم واحد فقط';
  end if;
  return new;
end $$;
revoke all on function public.solo_blocks_school_link() from public, anon, authenticated;

do $$
begin
  if to_regclass('public.school_links') is not null then
    drop trigger if exists school_links_not_solo on public.school_links;
    create trigger school_links_not_solo before insert or update on public.school_links
      for each row execute function public.solo_blocks_school_link();
  end if;
  if to_regclass('public.staff_links') is not null then
    drop trigger if exists staff_links_not_solo on public.staff_links;
    create trigger staff_links_not_solo before insert or update on public.staff_links
      for each row execute function public.solo_blocks_school_link();
  end if;
  if to_regclass('public.link_requests') is not null then
    drop trigger if exists link_requests_not_solo on public.link_requests;
    create trigger link_requests_not_solo before insert or update on public.link_requests
      for each row execute function public.solo_blocks_school_link();
  end if;
end $$;

notify pgrst, 'reload schema';
