-- حذف الحساب والبيانات من داخل التطبيق (شرط متاجر التطبيقات).
-- نفّذ هذا الملف بعد 007_attendance_behavior.sql.
--
-- المعلم أو الوكيل: يُحذف حسابه ويبقى سجل المدرسة (غياب/سلوك/درجات) منسوبًا إلى المدير.
-- المدير: يُحذف حسابه وكل بيانات المدرسة وحسابات أعضائها، ولا يمكن التراجع.

create or replace function public.delete_my_account() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_p public.profiles%rowtype;
  v_admin uuid;
  v_members uuid[];
begin
  if v_uid is null then raise exception 'يجب تسجيل الدخول أولًا'; end if;
  select * into v_p from public.profiles where user_id = v_uid;

  if not found then
    delete from auth.users where id = v_uid;
    return 'account';
  end if;

  if v_p.role = 'admin' then
    select array_agg(user_id) into v_members from public.profiles where school_id = v_p.school_id;
    delete from public.approvals where school_id = v_p.school_id;
    delete from public.behavior where school_id = v_p.school_id;
    delete from public.attendance where school_id = v_p.school_id;
    delete from public.grades where school_id = v_p.school_id;
    delete from public.teacher_assignments where school_id = v_p.school_id;
    delete from public.students where school_id = v_p.school_id;
    delete from public.classes where school_id = v_p.school_id;
    delete from public.subjects where school_id = v_p.school_id;
    delete from public.teacher_invites where school_id = v_p.school_id;
    delete from public.profiles where school_id = v_p.school_id;
    delete from public.schools where id = v_p.school_id;
    delete from auth.users where id = any(v_members);
    return 'school';
  end if;

  select user_id into v_admin from public.profiles
   where school_id = v_p.school_id and role = 'admin' order by created_at limit 1;
  if v_admin is null then raise exception 'تعذر إيجاد مدير المدرسة'; end if;
  update public.behavior set recorded_by = v_admin where school_id = v_p.school_id and recorded_by = v_uid;
  update public.grades set teacher_id = v_admin where school_id = v_p.school_id and teacher_id = v_uid;
  update public.approvals set signer_id = v_admin where school_id = v_p.school_id and signer_id = v_uid;
  delete from public.teacher_assignments where school_id = v_p.school_id and teacher_id = v_uid;
  delete from public.profiles where user_id = v_uid;
  delete from auth.users where id = v_uid;
  return 'account';
end $$;
revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;
