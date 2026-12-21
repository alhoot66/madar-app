-- استيراد المعلمين وإسناداتهم من Excel دفعة واحدة.
-- نفّذ هذا الملف بعد 032 (وهو ضمن madar-principal-all.sql).
--
-- لكل معلم في الملف:
--   - إن كان منضمًا للمدرسة بالاسم نفسه: يُضاف إسناده مباشرة.
--   - وإلا تُنشأ له دعوة (رمز دخول صالح 30 يومًا) تحمل إسناده، ويُطبَّق الإسناد تلقائيًا عند انضمامه.

alter table public.teacher_invites add column if not exists pending_assignments jsonb not null default '[]'::jsonb;

create or replace function public.import_teacher(p_full_name text, p_assignments jsonb) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid := public.my_school_id();
  v_name text := regexp_replace(trim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
  v_list jsonb;
  v_uid uuid;
  v_inv public.teacher_invites%rowtype;
  v_code text;
  v_n int;
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  if v_name = '' then raise exception 'اكتب اسم المعلم'; end if;
  if jsonb_typeof(coalesce(p_assignments, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_assignments, '[]'::jsonb)) > 60 then
    raise exception 'قائمة الإسناد غير صحيحة';
  end if;

  -- نحتفظ فقط بالفصول والمواد التابعة لهذه المدرسة، بلا تكرار.
  select coalesce(jsonb_agg(distinct jsonb_build_object('class_id', a.class_id, 'subject_id', a.subject_id)), '[]'::jsonb) into v_list
    from jsonb_to_recordset(coalesce(p_assignments, '[]'::jsonb)) as a(class_id uuid, subject_id uuid)
   where exists (select 1 from public.classes c where c.id = a.class_id and c.school_id = v_school)
     and exists (select 1 from public.subjects s where s.id = a.subject_id and s.school_id = v_school);

  -- 1) معلم منضم بالاسم نفسه
  select user_id into v_uid from public.profiles
   where school_id = v_school and role = 'teacher'
     and regexp_replace(trim(full_name), '\s+', ' ', 'g') = v_name
   limit 1;
  if v_uid is not null then
    insert into public.teacher_assignments(school_id, teacher_id, class_id, subject_id)
    select v_school, v_uid, a.class_id, a.subject_id
      from jsonb_to_recordset(v_list) as a(class_id uuid, subject_id uuid)
    on conflict (teacher_id, class_id, subject_id) do nothing;
    get diagnostics v_n = row_count;
    return jsonb_build_object('status', 'existing', 'added', v_n);
  end if;

  -- 2) دعوة سابقة لم تُستخدم بالاسم نفسه: نضيف لها الإسناد ونمدد صلاحيتها
  select * into v_inv from public.teacher_invites
   where school_id = v_school and used_by is null and role = 'teacher'
     and regexp_replace(trim(full_name), '\s+', ' ', 'g') = v_name
   order by created_at desc limit 1
   for update;
  if found then
    update public.teacher_invites
       set pending_assignments = (select coalesce(jsonb_agg(distinct x), '[]'::jsonb)
                                    from jsonb_array_elements(v_inv.pending_assignments || v_list) x),
           expires_at = greatest(expires_at, now() + interval '30 days')
     where id = v_inv.id;
    return jsonb_build_object('status', 'invite', 'code', v_inv.code, 'reused', true);
  end if;

  -- 3) دعوة جديدة
  v_code := public.create_teacher_invite(v_name, 'teacher');
  update public.teacher_invites
     set pending_assignments = v_list, expires_at = now() + interval '30 days'
   where code = v_code;
  return jsonb_build_object('status', 'invite', 'code', v_code, 'reused', false);
end $$;
revoke all on function public.import_teacher(text, jsonb) from public;
grant execute on function public.import_teacher(text, jsonb) to authenticated;

-- الانضمام: كما في 005، ثم يُطبَّق الإسناد المحفوظ في الدعوة.
create or replace function public.join_school(p_code text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.teacher_invites%rowtype;
begin
  if v_uid is null then raise exception 'يجب تسجيل الدخول أولًا'; end if;
  if exists (select 1 from public.profiles where user_id = v_uid) then
    raise exception 'هذا الحساب مرتبط بمدرسة مسبقًا';
  end if;
  select * into v_inv from public.teacher_invites
   where code = upper(trim(p_code)) and used_by is null
   for update;
  if not found then raise exception 'رمز الدعوة غير صحيح أو مستخدم من قبل'; end if;
  if v_inv.expires_at < now() then raise exception 'انتهت صلاحية رمز الدعوة. اطلب رمزًا جديدًا من إدارة المدرسة'; end if;

  insert into public.profiles(user_id, school_id, full_name, role)
  values (v_uid, v_inv.school_id, v_inv.full_name, v_inv.role);
  update public.teacher_invites set used_by = v_uid, used_at = now() where id = v_inv.id;

  insert into public.teacher_assignments(school_id, teacher_id, class_id, subject_id)
  select v_inv.school_id, v_uid, a.class_id, a.subject_id
    from jsonb_to_recordset(coalesce(v_inv.pending_assignments, '[]'::jsonb)) as a(class_id uuid, subject_id uuid)
   where exists (select 1 from public.classes c where c.id = a.class_id and c.school_id = v_inv.school_id)
     and exists (select 1 from public.subjects s where s.id = a.subject_id and s.school_id = v_inv.school_id)
  on conflict (teacher_id, class_id, subject_id) do nothing;
  return v_inv.school_id;
end $$;
revoke all on function public.join_school(text) from public;
grant execute on function public.join_school(text) to authenticated;
