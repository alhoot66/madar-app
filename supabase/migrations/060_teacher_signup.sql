-- 060: تسجيل المعلم بنفسه (اسم المدرسة، والاسم، وبريد وكلمة مرور)، وإيقاف رموز الدعوة.
-- نفّذه بعد 059. آمن للتكرار، ولا يحذف ولا يغيّر أي حساب موجود.
--   1) المعلم يطلب من الطريق نفسه الذي يطلب منه الوكيل والمرشد، ولا يرى شيئًا حتى يوافق المدير.
--   2) عند الموافقة يختار المدير اسم المعلم من أسماء المدرسة (إن كان مضافًا)، فينتقل إليه إسناده وجدوله.
--   3) رموز الدعوة القديمة لا تعمل بعد الآن، ويبقى سجلها في teacher_invites كما هو.

alter table public.staff_signups drop constraint if exists staff_signups_role_check;
alter table public.staff_signups add constraint staff_signups_role_check check (role in ('teacher', 'deputy', 'counselor'));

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
  if p_role is null or p_role not in ('teacher', 'deputy', 'counselor') then raise exception 'اختر نوع الحساب'; end if;
  if not exists (select 1 from public.schools where id = p_school) then raise exception 'اختر المدرسة من القائمة'; end if;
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

-- p_record: الاسم المضاف في المدرسة بلا حساب، الذي يعود إليه هذا المعلم. فارغ = معلم جديد، أو مطابقة الاسم تلقائيًا.
drop function if exists public.decide_staff_signup(uuid, boolean, text, integer, text, text, text);
create or replace function public.decide_staff_signup(p_user_id uuid, p_approve boolean, p_full_name text, p_num integer, p_role text, p_stage text default null, p_duty text default null, p_record uuid default null)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v public.staff_signups%rowtype;
  v_name text;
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
  -- المعلم المضاف بالاسم من قبل: يأخذ اسمه كما هو في المدرسة، فينقل المشغّل (041) إسناده وجدوله إليه.
  v_name := v.full_name;
  if p_record is not null then
    select p.full_name into v_name from public.profiles p
     where p.user_id = p_record and p.school_id = v_school and p.no_account and p.role = 'teacher' and v.role = 'teacher';
    if not found then raise exception 'الاسم المختار لم يعد متاحًا. حدّث الصفحة واختر من جديد'; end if;
  end if;
  if exists (select 1 from public.profiles p where p.school_id = v_school and not p.no_account
                and public.madar_norm_name(p.full_name) = public.madar_norm_name(v_name)) then
    raise exception 'هذا الاسم له حساب من قبل. ارفض الطلب، وأعطه كلمة مرور جديدة من صفحة «المعلمون»';
  end if;
  if exists (select 1 from public.profiles p where p.school_id = v_school and p.no_account and (p.role = 'teacher') <> (v.role = 'teacher')
                and public.madar_norm_name(p.full_name) = public.madar_norm_name(v_name)) then
    raise exception 'هذا الاسم مضاف عندك بنوع حساب آخر. احذفه أو عدّل اسمه أولًا، أو ارفض الطلب';
  end if;
  insert into public.profiles(user_id, school_id, full_name, role, staff_stage, staff_duty)
  values (v.user_id, v_school, v_name, v.role, v.stage, v.duty);
  delete from public.staff_signups where user_id = p_user_id;
  return true;
end $$;
revoke all on function public.decide_staff_signup(uuid, boolean, text, integer, text, text, text, uuid) from public, anon;
grant execute on function public.decide_staff_signup(uuid, boolean, text, integer, text, text, text, uuid) to authenticated;

create or replace function public.join_school(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  raise exception 'توقفت رموز الدعوة. سجّل حسابك من صفحة الدخول باختيار اسم مدرستك';
end $$;
revoke all on function public.join_school(text) from public, anon;
grant execute on function public.join_school(text) to authenticated;

notify pgrst, 'reload schema';
