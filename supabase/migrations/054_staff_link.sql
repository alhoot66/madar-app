-- 054: الوكيل والمرشد الطلابي بالاسم فقط (بلا بريد)، ودخولهما برابط خاص بالإدارة بعد موافقة المدير.
-- نفّذه بعد 053. آمن للتكرار. لا يغيّر رابط المعلمين (043) ولا أي حساب موجود.
--
-- هذه الحسابات ترى المدرسة كلها، لذلك:
--   1) لها رابط مستقل بمفتاح مختلف، وأسماؤها لا تظهر أبدًا في رابط المعلمين ولا يمكن طلبها منه.
--   2) كل طلب يُعرض بدوره، ويوافق عليه المدير وحده وواحدًا واحدًا. «موافقة على الكل» (decide_joins) لا تشمله.
--   3) الدور يُؤخذ من السجل الذي كتبه المدير لا من الطلب، ويجب أن يطابق الدور الذي رآه المدير وقت الموافقة.
--   4) من له بريد وكلمة مرور لا يظهر في الرابط، فلا يُستبدل حسابه من هنا.

create table if not exists public.staff_links(
  school_id uuid primary key references public.schools(id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now()
);
alter table public.staff_links enable row level security;
revoke all on public.staff_links from public, anon, authenticated;

create or replace function public.madar_staff_link_eligible(p public.profiles) returns boolean
language sql immutable set search_path = '' as $$
  select p.role in ('deputy', 'counselor') and p.active and (p.no_account or p.via_link)
$$;
revoke all on function public.madar_staff_link_eligible(public.profiles) from public, anon, authenticated;

-- 1) إضافة وكلاء ومرشدين بالاسم (للمدير فقط). كل عنصر: {full_name, role, stage?, duty?}.
--    يعيد لكل اسم: added أو exists (مع دور السجل الموجود).
create or replace function public.add_staff_records(p_staff jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_out jsonb := '[]'::jsonb;
  v_name text; v_role text; v_stage text; v_duty text; v_have text;
  r jsonb;
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  if p_staff is null or jsonb_typeof(p_staff) <> 'array' then raise exception 'لا توجد أسماء'; end if;
  if jsonb_array_length(p_staff) > 200 then raise exception 'الأسماء كثيرة. أضفها على دفعات'; end if;
  for r in select value from jsonb_array_elements(p_staff) loop
    v_name := regexp_replace(trim(coalesce(r ->> 'full_name', '')), '\s+', ' ', 'g');
    v_role := r ->> 'role'; v_stage := nullif(r ->> 'stage', ''); v_duty := nullif(r ->> 'duty', '');
    if v_name = '' or length(v_name) > 120 then raise exception 'اكتب الاسم الكامل'; end if;
    if v_role is null or v_role not in ('deputy', 'counselor') then raise exception 'نوع الحساب غير صحيح: %', v_name; end if;
    select p.role into v_have from public.profiles p
     where p.school_id = v_school and public.madar_norm_name(p.full_name) = public.madar_norm_name(v_name) limit 1;
    if found then
      v_out := v_out || jsonb_build_object('full_name', v_name, 'status', 'exists', 'role', v_have);
      continue;
    end if;
    -- قيود profiles (050 و052 و053) ترفض أي مرحلة أو اختصاص غير معروف.
    insert into public.profiles(user_id, school_id, full_name, role, staff_stage, staff_duty, no_account)
    values (gen_random_uuid(), v_school, v_name, v_role, v_stage, v_duty, true);
    v_out := v_out || jsonb_build_object('full_name', v_name, 'status', 'added', 'role', v_role);
  end loop;
  return v_out;
end $$;
revoke all on function public.add_staff_records(jsonb) from public, anon;
grant execute on function public.add_staff_records(jsonb) to authenticated;

-- 2) رابط الإدارة (للمدير). p_renew = true يلغي الرابط القديم وطلبات الوكلاء والمرشدين المعلقة.
create or replace function public.staff_link(p_renew boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  if p_renew then
    delete from public.staff_links where school_id = v_school;
    delete from public.link_requests q using public.profiles p
     where q.school_id = v_school and p.user_id = q.record_id and p.role <> 'teacher';
  end if;
  insert into public.staff_links(school_id, token)
  values (v_school, replace(gen_random_uuid()::text, '-', ''))
  on conflict (school_id) do nothing;
  return jsonb_build_object(
    'token', (select token from public.staff_links where school_id = v_school),
    'names', (select count(*) from public.profiles p where p.school_id = v_school and public.madar_staff_link_eligible(p)),
    'joined', (select count(*) from public.profiles p where p.school_id = v_school and public.madar_staff_link_eligible(p) and not p.no_account));
end $$;
revoke all on function public.staff_link(boolean) from public, anon;
grant execute on function public.staff_link(boolean) to authenticated;

-- 3) ما يراه من يفتح رابط الإدارة: اسم المدرسة وأسماء الوكلاء والمرشدين، بلا أدوارهم.
create or replace function public.staff_link_info(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_school uuid;
begin
  select school_id into v_school from public.staff_links where token = p_token;
  if v_school is null then return null; end if;
  return (select jsonb_build_object(
    'school', s.name, 'school_type', s.school_type,
    'teachers', coalesce((select jsonb_agg(jsonb_build_object('id', p.user_id, 'name', p.full_name) order by p.full_name)
                            from public.profiles p where p.school_id = v_school and public.madar_staff_link_eligible(p)), '[]'::jsonb))
    from public.schools s where s.id = v_school);
end $$;
revoke all on function public.staff_link_info(text) from public;
grant execute on function public.staff_link_info(text) to anon, authenticated;

-- 4) الوكيل أو المرشد يختار اسمه. لا يُرسل دورًا، ولا يحصل على شيء قبل الموافقة.
create or replace function public.request_staff_join(p_token text, p_record uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_school uuid;
begin
  if v_uid is null then raise exception 'تعذر الدخول. افتح الرابط مرة أخرى'; end if;
  if exists (select 1 from public.profiles where user_id = v_uid) then return public.my_join_status(); end if;
  select school_id into v_school from public.staff_links where token = p_token;
  if v_school is null then raise exception 'الرابط قديم أو غير صحيح. اطلب الرابط الجديد من إدارة المدرسة'; end if;
  if not exists (select 1 from public.profiles p
                  where p.user_id = p_record and p.school_id = v_school and public.madar_staff_link_eligible(p)) then
    raise exception 'الاسم غير موجود. حدّث الصفحة واختر اسمك';
  end if;
  delete from public.link_requests where user_id = v_uid;
  if (select count(*) from public.link_requests where school_id = v_school and status = 'pending') >= 300 then
    raise exception 'الطلبات المعلقة كثيرة. تواصل مع إدارة المدرسة';
  end if;
  insert into public.link_requests(school_id, record_id, user_id, num)
  values (v_school, p_record, v_uid, 100 + floor(random() * 900)::int);
  return public.my_join_status();
end $$;
revoke all on function public.request_staff_join(text, uuid) from public, anon;
grant execute on function public.request_staff_join(text, uuid) to authenticated;

-- 5) قائمة طلبات المعلمين (043) تبقى للمعلمين فقط، حتى لا يظهر فيها وكيل بلا دوره في نسخة قديمة من البرنامج.
create or replace function public.pending_joins() returns table(id uuid, full_name text, num smallint, created_at timestamptz, replaces boolean, rivals integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  return query
    select r.id, p.full_name, r.num, r.created_at, not p.no_account,
           (count(*) over (partition by r.record_id))::int - 1
      from public.link_requests r join public.profiles p on p.user_id = r.record_id
     where r.school_id = public.my_school_id() and r.status = 'pending' and p.role = 'teacher'
     order by p.full_name, r.created_at;
end $$;
revoke all on function public.pending_joins() from public, anon;
grant execute on function public.pending_joins() to authenticated;

create or replace function public.pending_staff_joins()
returns table(id uuid, full_name text, role text, stage text, duty text, num smallint, created_at timestamptz, replaces boolean, rivals integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  return query
    select r.id, p.full_name, p.role::text, p.staff_stage, p.staff_duty, r.num, r.created_at, not p.no_account,
           (count(*) over (partition by r.record_id))::int - 1
      from public.link_requests r join public.profiles p on p.user_id = r.record_id
     where r.school_id = public.my_school_id() and r.status = 'pending' and p.role in ('deputy', 'counselor')
     order by p.full_name, r.created_at;
end $$;
revoke all on function public.pending_staff_joins() from public, anon;
grant execute on function public.pending_staff_joins() to authenticated;

-- 6) موافقة المدير على وكيل أو مرشد واحد. p_role وp_stage وp_duty هي ما رآه المدير على الشاشة؛
--    إن تغيّر السجل بعدها تُرفض العملية. الرفض يتم بالدالة الحالية decide_joins(ids, false).
create or replace function public.approve_staff_join(p_id uuid, p_role text, p_stage text default null, p_duty text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_req public.link_requests%rowtype;
  v_rec public.profiles%rowtype;
  r record;
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  select * into v_req from public.link_requests where id = p_id and school_id = v_school and status = 'pending' for update;
  if not found then return false; end if;
  select * into v_rec from public.profiles where user_id = v_req.record_id and school_id = v_school for update;
  if not found or not public.madar_staff_link_eligible(v_rec) then return false; end if;
  if v_rec.role::text is distinct from p_role or v_rec.staff_stage is distinct from nullif(p_stage, '')
     or v_rec.staff_duty is distinct from nullif(p_duty, '') then
    raise exception 'تغيّر نوع الحساب بعد فتح الصفحة. حدّثها ثم راجع الطلب';
  end if;
  if exists (select 1 from public.profiles where user_id = v_req.user_id) then return false; end if;

  delete from public.link_requests where id = v_req.id;
  update public.link_requests set status = 'rejected' where record_id = v_req.record_id;

  insert into public.profiles(user_id, school_id, full_name, role, staff_stage, staff_duty, created_at, no_account, via_link)
  values (v_req.user_id, v_school, v_rec.full_name, v_rec.role, v_rec.staff_stage, v_rec.staff_duty, v_rec.created_at, true, true);
  if not v_rec.no_account then
    -- جهاز بديل: ما سجله من دخوله القديم يُنسب إليه، ثم يتوقف القديم.
    perform set_config('madar.moving', '1', true);
    for r in select c.table_name, c.column_name from information_schema.columns c
               join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
              where c.table_schema = 'public' and c.data_type = 'uuid' and c.column_name in ('recorded_by', 'requested_by') loop
      execute format('update public.%I set %I = $1 where %I = $2', r.table_name, r.column_name, r.column_name)
        using v_req.user_id, v_req.record_id;
    end loop;
    perform set_config('madar.moving', '', true);
    update public.profiles set no_account = true where user_id = v_req.record_id;
  end if;
  perform public.madar_move_teacher(v_req.record_id, v_req.user_id, v_school);
  update public.profiles set no_account = false where user_id = v_req.user_id;
  delete from auth.users where id = v_req.record_id and is_anonymous;
  return true;
end $$;
revoke all on function public.approve_staff_join(uuid, text, text, text) from public, anon;
grant execute on function public.approve_staff_join(uuid, text, text, text) to authenticated;

notify pgrst, 'reload schema';
