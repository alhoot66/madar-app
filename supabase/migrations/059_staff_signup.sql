-- 059: تسجيل الوكيل والمرشد الطلابي بنفسه من صفحة الدخول (بريد وكلمة مرور)، ولا يدخل إلا بعد موافقة المدير.
-- نفّذه بعد 054. آمن للتكرار، ولا يغيّر أي حساب موجود.
--   1) البحث عن المدرسة يعيد أسماء المدارس فقط، ومن 3 أحرف فأكثر.
--   2) الطلب لا يعطي أي صلاحية: لا يُنشأ لصاحبه ملف في profiles إلا بالموافقة، والمعلم والمدير لا يُطلبان من هنا.
--   3) المدير يوافق على كل طلب وحده، وعلى النوع الذي رآه على الشاشة. من كان اسمه مضافًا بلا بريد يُربط سجله تلقائيًا (041).

create table if not exists public.staff_signups(
  user_id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  full_name text not null check (length(full_name) between 5 and 120),
  role text not null check (role in ('deputy', 'counselor')),
  stage text check (stage in ('ابتدائي', 'متوسط', 'ثانوي')),
  duty text check (duty is null or (role = 'deputy' and duty in ('students', 'teachers', 'school'))),
  num smallint not null,
  status text not null default 'pending' check (status in ('pending', 'rejected')),
  created_at timestamptz not null default now()
);
create index if not exists staff_signups_school_idx on public.staff_signups(school_id, status);
-- لا وصول مباشر؛ كل شيء عبر الدوال أدناه.
alter table public.staff_signups enable row level security;
revoke all on public.staff_signups from public, anon, authenticated;

create or replace function public.search_schools(p_query text) returns table(id uuid, name text, school_type text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.school_type::text from public.schools s
   where length(public.madar_norm_name(p_query)) >= 3
     and position(public.madar_norm_name(p_query) in public.madar_norm_name(s.name)) > 0
   order by s.name limit 8
$$;
revoke all on function public.search_schools(text) from public;
grant execute on function public.search_schools(text) to anon, authenticated;

create or replace function public.my_staff_signup() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.profiles where user_id = (select auth.uid())) then jsonb_build_object('status', 'approved')
    else coalesce((select jsonb_build_object('status', r.status, 'name', r.full_name, 'num', r.num, 'school', s.name, 'school_type', s.school_type)
                     from public.staff_signups r join public.schools s on s.id = r.school_id
                    where r.user_id = (select auth.uid())), jsonb_build_object('status', 'none')) end
$$;
revoke all on function public.my_staff_signup() from public, anon;
grant execute on function public.my_staff_signup() to authenticated;

-- طلب واحد لكل حساب، والطلب الجديد يحل محل السابق.
create or replace function public.request_staff_signup(p_school uuid, p_full_name text, p_role text, p_stage text default null, p_duty text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := regexp_replace(trim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
begin
  -- الدخول المجهول (رابط المدرسة) له طريقه في 054، وهنا يلزم بريد.
  if not exists (select 1 from auth.users where id = v_uid and coalesce(email, '') <> '') then raise exception 'سجّل بالبريد وكلمة المرور أولًا'; end if;
  if exists (select 1 from public.profiles where user_id = v_uid) then return public.my_staff_signup(); end if;
  if length(v_name) not between 5 and 120 then raise exception 'اكتب الاسم الكامل'; end if;
  if p_role is null or p_role not in ('deputy', 'counselor') then raise exception 'اختر نوع الحساب'; end if;
  if not exists (select 1 from public.schools where id = p_school) then raise exception 'اختر المدرسة من القائمة'; end if;
  if (select count(*) from public.staff_signups where school_id = p_school and status = 'pending' and user_id <> v_uid) >= 100 then
    raise exception 'الطلبات المعلقة كثيرة. تواصل مع إدارة المدرسة';
  end if;
  delete from public.staff_signups where user_id = v_uid;
  insert into public.staff_signups(user_id, school_id, full_name, role, stage, duty, num)
  values (v_uid, p_school, v_name, p_role, nullif(p_stage, ''), nullif(p_duty, ''), 100 + floor(random() * 900)::int);
  return public.my_staff_signup();
end $$;
revoke all on function public.request_staff_signup(uuid, text, text, text, text) from public, anon;
grant execute on function public.request_staff_signup(uuid, text, text, text, text) to authenticated;

-- الطلبات المعلقة (للمدير). num جزء من القرار: لو أعاد صاحب الطلب الإرسال ببيانات أخرى تغيّر الرقم فلا ينفذ القرار القديم.
create or replace function public.pending_staff_signups()
returns table(user_id uuid, full_name text, email text, role text, stage text, duty text, num smallint, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  return query
    select r.user_id, r.full_name, u.email::text, r.role, r.stage, r.duty, r.num, r.created_at
      from public.staff_signups r join auth.users u on u.id = r.user_id
     where r.school_id = public.my_school_id() and r.status = 'pending'
       and not exists (select 1 from public.profiles p where p.user_id = r.user_id)
     order by r.full_name, r.created_at;
end $$;
revoke all on function public.pending_staff_signups() from public, anon;
grant execute on function public.pending_staff_signups() to authenticated;

create or replace function public.decide_staff_signup(p_user_id uuid, p_approve boolean, p_full_name text, p_num integer, p_role text, p_stage text default null, p_duty text default null)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v public.staff_signups%rowtype;
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  select * into v from public.staff_signups where user_id = p_user_id and school_id = v_school and status = 'pending' for update;
  -- يجب أن يطابق الطلبُ ما رآه المدير على الشاشة.
  if not found or v.num is distinct from p_num or v.full_name is distinct from p_full_name or v.role is distinct from p_role
     or v.stage is distinct from nullif(p_stage, '') or v.duty is distinct from nullif(p_duty, '') then return false; end if;
  if exists (select 1 from public.profiles where user_id = p_user_id) then return false; end if;
  if not p_approve then
    update public.staff_signups set status = 'rejected' where user_id = p_user_id;
    return true;
  end if;
  if exists (select 1 from public.profiles p where p.school_id = v_school and not p.no_account
                and public.madar_norm_name(p.full_name) = public.madar_norm_name(v.full_name)) then
    raise exception 'هذا الاسم له حساب من قبل. ارفض الطلب، وأعطه كلمة مرور جديدة من صفحة «المعلمون»';
  end if;
  if exists (select 1 from public.profiles p where p.school_id = v_school and p.no_account and p.role = 'teacher'
                and public.madar_norm_name(p.full_name) = public.madar_norm_name(v.full_name)) then
    raise exception 'هذا الاسم مضاف عندك كمعلم. احذفه أو عدّل اسمه أولًا، أو ارفض الطلب';
  end if;
  insert into public.profiles(user_id, school_id, full_name, role, staff_stage, staff_duty)
  values (v.user_id, v_school, v.full_name, v.role, v.stage, v.duty);
  delete from public.staff_signups where user_id = p_user_id;
  return true;
end $$;
revoke all on function public.decide_staff_signup(uuid, boolean, text, integer, text, text, text) from public, anon;
grant execute on function public.decide_staff_signup(uuid, boolean, text, integer, text, text, text) to authenticated;

notify pgrst, 'reload schema';
