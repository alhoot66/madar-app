-- 043: دخول المعلمين برابط واحد للمدرسة، بلا رمز دعوة ولا بريد ولا كلمة مرور.
-- نفّذه بعد 042 (وهو ضمن madar-principal-all.sql). آمن للتكرار.
-- يلزم معه في Supabase: Authentication ← Sign In / Providers ← تفعيل «Allow anonymous sign-ins».
--
-- الفكرة:
--   1) للمدرسة رابط واحد فيه مفتاح عشوائي طويل. المدير يرسله في مجموعة المعلمين.
--   2) المعلم يفتحه ويختار اسمه، فيُرسل طلب. قبل الموافقة لا يرى أي بيانات (لا ملف له في profiles).
--   3) المدير يوافق (على واحد أو عدة طلبات معًا)، فيصبح جوال المعلم حسابه، ويُنقل إليه إسناده وجدوله.
--   4) إذا غيّر المعلم جواله، أو نسي بريده وكلمة مروره، يختار اسمه، وبعد الموافقة يتوقف دخوله القديم وتبقى سجلاته.
--   5) أصحاب رموز الدعوة الذين لم ينضموا تظهر أسماؤهم في الرابط تلقائيًا، وتُلغى رموزهم بعد الموافقة.
-- الرابط يكشف اسم المدرسة وأسماء المعلمين فقط، ويستطيع المدير تغييره في أي وقت.

-- حساب دخل برابط المدرسة (جوال)، لا ببريد وكلمة مرور.
alter table public.profiles add column if not exists via_link boolean not null default false;

create table if not exists public.school_links(
  school_id uuid primary key references public.schools(id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.link_requests(
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  record_id uuid not null references public.profiles(user_id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  num smallint not null,
  status text not null default 'pending' check (status in ('pending', 'rejected')),
  created_at timestamptz not null default now()
);
create index if not exists link_requests_school_idx on public.link_requests(school_id, status);
create index if not exists link_requests_record_idx on public.link_requests(record_id);

-- لا وصول مباشر للجدولين من التطبيق؛ كل شيء عبر الدوال أدناه.
alter table public.school_links enable row level security;
alter table public.link_requests enable row level security;
revoke all on public.school_links, public.link_requests from public, anon, authenticated;

-- من يظهر اسمه في الرابط: كل معلم نشط. الوكيل والمدير لا يدخلان من هنا.
create or replace function public.madar_link_eligible(p public.profiles) returns boolean
language sql immutable set search_path = '' as $$
  select p.role = 'teacher' and p.active
$$;
revoke all on function public.madar_link_eligible(public.profiles) from public, anon, authenticated;

-- 1) رابط المدرسة (للمدير). p_renew = true يلغي الرابط القديم والطلبات المعلقة منه.
create or replace function public.school_link(p_renew boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_token text;
  v_id uuid;
  r record;
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  -- من له رمز دعوة لم يستخدمه يصبح اسمًا في الرابط، ومعه إسناده المحفوظ في الدعوة (033).
  for r in select distinct on (public.madar_norm_name(i.full_name)) i.full_name, to_jsonb(i) -> 'pending_assignments' as list
             from public.teacher_invites i
            where i.school_id = v_school and i.used_by is null and i.role = 'teacher' and trim(i.full_name) <> ''
              and not exists (select 1 from public.profiles p where p.school_id = v_school
                                 and public.madar_norm_name(p.full_name) = public.madar_norm_name(i.full_name))
            order by public.madar_norm_name(i.full_name), i.created_at desc loop
    insert into public.profiles(user_id, school_id, full_name, role, no_account)
    values (gen_random_uuid(), v_school, regexp_replace(trim(r.full_name), '\s+', ' ', 'g'), 'teacher', true)
    returning user_id into v_id;
    insert into public.teacher_assignments(school_id, teacher_id, class_id, subject_id)
    select v_school, v_id, a.class_id, a.subject_id
      from jsonb_to_recordset(coalesce(r.list, '[]'::jsonb)) as a(class_id uuid, subject_id uuid)
     where exists (select 1 from public.classes c where c.id = a.class_id and c.school_id = v_school)
       and exists (select 1 from public.subjects s where s.id = a.subject_id and s.school_id = v_school)
    on conflict (teacher_id, class_id, subject_id) do nothing;
  end loop;
  if p_renew then
    delete from public.school_links where school_id = v_school;
    delete from public.link_requests where school_id = v_school;
  end if;
  insert into public.school_links(school_id, token)
  values (v_school, replace(gen_random_uuid()::text, '-', ''))
  on conflict (school_id) do nothing;
  select token into v_token from public.school_links where school_id = v_school;
  return jsonb_build_object(
    'token', v_token,
    'names', (select count(*) from public.profiles p where p.school_id = v_school and public.madar_link_eligible(p)),
    'joined', (select count(*) from public.profiles p where p.school_id = v_school and public.madar_link_eligible(p) and not p.no_account));
end $$;
revoke all on function public.school_link(boolean) from public, anon;
grant execute on function public.school_link(boolean) to authenticated;

-- 2) ما يراه من يفتح الرابط: اسم المدرسة وأسماء المعلمين فقط.
create or replace function public.school_link_info(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_school uuid;
begin
  select school_id into v_school from public.school_links where token = p_token;
  if v_school is null then return null; end if;
  return (select jsonb_build_object(
    'school', s.name, 'school_type', s.school_type,
    'teachers', coalesce((select jsonb_agg(jsonb_build_object('id', p.user_id, 'name', p.full_name) order by p.full_name)
                            from public.profiles p where p.school_id = v_school and public.madar_link_eligible(p)), '[]'::jsonb))
    from public.schools s where s.id = v_school);
end $$;
revoke all on function public.school_link_info(text) from public;
grant execute on function public.school_link_info(text) to anon, authenticated;

-- 3) حالة هذا الجوال: approved / pending / rejected / none
create or replace function public.my_join_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v jsonb;
begin
  if v_uid is null then return jsonb_build_object('status', 'none'); end if;
  if exists (select 1 from public.profiles where user_id = v_uid) then return jsonb_build_object('status', 'approved'); end if;
  select jsonb_build_object('status', r.status, 'name', p.full_name, 'num', r.num) into v
    from public.link_requests r join public.profiles p on p.user_id = r.record_id
   where r.user_id = v_uid;
  return coalesce(v, jsonb_build_object('status', 'none'));
end $$;
revoke all on function public.my_join_status() from public, anon;
grant execute on function public.my_join_status() to authenticated;

-- 4) المعلم يختار اسمه. طلب واحد لكل جوال؛ الاختيار الجديد يلغي السابق
--    (برقم داخلي جديد، فلا يوافق المدير على اسم غير الذي رآه).
create or replace function public.request_link_join(p_token text, p_record uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_school uuid;
begin
  if v_uid is null then raise exception 'تعذر الدخول. افتح الرابط مرة أخرى'; end if;
  if exists (select 1 from public.profiles where user_id = v_uid) then return public.my_join_status(); end if;
  select school_id into v_school from public.school_links where token = p_token;
  if v_school is null then raise exception 'الرابط قديم أو غير صحيح. اطلب الرابط الجديد من إدارة المدرسة'; end if;
  if not exists (select 1 from public.profiles p
                  where p.user_id = p_record and p.school_id = v_school and public.madar_link_eligible(p)) then
    raise exception 'الاسم غير موجود. حدّث الصفحة واختر اسمك';
  end if;
  delete from public.link_requests where user_id = v_uid or (school_id = v_school and created_at < now() - interval '30 days');
  if (select count(*) from public.link_requests where school_id = v_school and status = 'pending') >= 300 then
    raise exception 'الطلبات المعلقة كثيرة. تواصل مع إدارة المدرسة';
  end if;
  insert into public.link_requests(school_id, record_id, user_id, num)
  values (v_school, p_record, v_uid, 10 + floor(random() * 90)::int);
  return public.my_join_status();
end $$;
revoke all on function public.request_link_join(text, uuid) from public, anon;
grant execute on function public.request_link_join(text, uuid) to authenticated;

-- 5) الطلبات المعلقة (للمدير).
--    replaces: للاسم دخول سابق (جوال معتمد أو بريد) يتوقف عند الموافقة. rivals: عدد الطلبات الأخرى على الاسم نفسه.
create or replace function public.pending_joins() returns table(id uuid, full_name text, num smallint, created_at timestamptz, replaces boolean, rivals integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  return query
    select r.id, p.full_name, r.num, r.created_at, not p.no_account,
           (count(*) over (partition by r.record_id))::int - 1
      from public.link_requests r join public.profiles p on p.user_id = r.record_id
     where r.school_id = public.my_school_id() and r.status = 'pending'
     order by p.full_name, r.created_at;
end $$;
revoke all on function public.pending_joins() from public, anon;
grant execute on function public.pending_joins() to authenticated;

-- نقل سجل المعلم من جوال إلى جوال يجب ألا يغيّر من رصد الغياب ولا وقته.
create or replace function public.attendance_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('madar.moving', true) = '1' then return new; end if;
  if auth.uid() is not null then new.recorded_by := auth.uid(); end if;
  new.recorded_at := now();
  return new;
end $$;
revoke all on function public.attendance_stamp() from public;

-- 6) موافقة المدير أو رفضه، لعدة طلبات معًا. يعيد عدد ما نُفّذ.
create or replace function public.decide_joins(p_ids uuid[], p_approve boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_req public.link_requests%rowtype;
  v_rec public.profiles%rowtype;
  v_n int := 0;
  r record;
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  if not p_approve then
    update public.link_requests set status = 'rejected'
     where id = any(p_ids) and school_id = v_school and status = 'pending';
    get diagnostics v_n = row_count;
    return v_n;
  end if;
  if exists (select 1 from public.link_requests where id = any(p_ids) and school_id = v_school and status = 'pending'
              group by record_id having count(*) > 1) then
    raise exception 'أكثر من جوال طلب الاسم نفسه. وافق على واحد منهم فقط';
  end if;

  for v_req in select * from public.link_requests
                where id = any(p_ids) and school_id = v_school and status = 'pending' order by id for update loop
    select * into v_rec from public.profiles where user_id = v_req.record_id and school_id = v_school for update;
    continue when not found or not public.madar_link_eligible(v_rec);
    continue when exists (select 1 from public.profiles where user_id = v_req.user_id);

    delete from public.link_requests where id = v_req.id;
    -- بقية الطلبات على الاسم نفسه تُرفض.
    update public.link_requests set status = 'rejected' where record_id = v_req.record_id;

    -- no_account = true أثناء النقل حتى لا يعمل الربط التلقائي بالاسم، ثم يصبح حسابًا كاملًا.
    insert into public.profiles(user_id, school_id, full_name, role, created_at, no_account, via_link)
    values (v_req.user_id, v_school, v_rec.full_name, 'teacher', v_rec.created_at, true, true);
    if not v_rec.no_account then
      -- جوال بديل: ننسب ما سجله المعلم من دخوله القديم إليه، ثم نوقف القديم.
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
    -- رمز دعوة قديم للاسم نفسه لا يبقى صالحًا.
    delete from public.teacher_invites where school_id = v_school and used_by is null and role = 'teacher'
       and public.madar_norm_name(full_name) = public.madar_norm_name(v_rec.full_name);
    -- الجوال القديم يُحذف حسابه. حساب البريد يبقى بلا مدرسة، فلا يرى شيئًا ويستطيع صاحبه اختيار اسمه به.
    delete from auth.users where id = v_req.record_id and is_anonymous;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke all on function public.decide_joins(uuid[], boolean) from public, anon;
grant execute on function public.decide_joins(uuid[], boolean) to authenticated;

-- 7) إغلاق ثغرة من 041: Supabase يمنح anon وauthenticated تنفيذ كل دالة جديدة تلقائيًا، و«from public» لا يسحبه.
--    هذه الدالة داخلية وبلا فحص صلاحية، فلا يجوز أن يستدعيها أحد مباشرة.
revoke all on function public.madar_move_teacher(uuid, uuid, uuid) from public, anon, authenticated;
