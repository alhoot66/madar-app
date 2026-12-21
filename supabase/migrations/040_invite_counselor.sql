-- رموز الدعوة تقبل نوع «مرشد طلابي» أيضًا. نفّذه بعد 039. آمن للتكرار.

create or replace function public.create_teacher_invite(p_full_name text, p_role text default 'teacher') returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_bytes bytea;
  i int;
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  if coalesce(trim(p_full_name), '') = '' then raise exception 'اكتب الاسم'; end if;
  if p_role not in ('teacher', 'deputy', 'counselor') then raise exception 'نوع الحساب غير صحيح'; end if;
  loop
    -- gen_random_uuid مولّد آمن مدمج في Postgres، والبايتات 0..5 منه عشوائية بالكامل.
    v_bytes := uuid_send(gen_random_uuid());
    v_code := '';
    for i in 0..5 loop
      -- 256 قابلة للقسمة على 32، فالتوزيع متساوٍ بين الأحرف.
      v_code := v_code || substr(v_alphabet, 1 + (get_byte(v_bytes, i) % 32), 1);
    end loop;
    exit when not exists (select 1 from public.teacher_invites where code = v_code);
  end loop;
  insert into public.teacher_invites(school_id, full_name, code, role)
  values (public.my_school_id(), trim(p_full_name), v_code, p_role);
  return v_code;
end $$;
revoke all on function public.create_teacher_invite(text, text) from public;
grant execute on function public.create_teacher_invite(text, text) to authenticated;
