-- حذف معلم أو وكيل من المدرسة نهائيًا (للمدير).
-- نفّذ هذا الملف بعد 033 (وهو ضمن madar-principal-all.sql).
-- سجلات المدرسة التي كتبها (سلوك، درجات، اعتمادات) تبقى وتُنسب للمدير، مثل حذف المعلم لحسابه بنفسه.
-- جدول حصصه وإسناده وانتظاره ومتابعته تُحذف معه.

create or replace function public.remove_member(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := (select auth.uid());
  v_school uuid := public.my_school_id();
  v_p public.profiles%rowtype;
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  if p_user_id = v_admin then raise exception 'لا يمكن حذف حسابك من هنا'; end if;
  select * into v_p from public.profiles where user_id = p_user_id and school_id = v_school;
  if not found then raise exception 'الحساب غير موجود في مدرستك'; end if;
  if v_p.role = 'admin' then raise exception 'لا يمكن حذف مدير'; end if;

  update public.behavior set recorded_by = v_admin where school_id = v_school and recorded_by = p_user_id;
  update public.grades set teacher_id = v_admin where school_id = v_school and teacher_id = p_user_id;
  update public.approvals set signer_id = v_admin where school_id = v_school and signer_id = p_user_id;
  delete from public.teacher_assignments where school_id = v_school and teacher_id = p_user_id;
  delete from public.teacher_invites where used_by = p_user_id;
  delete from public.profiles where user_id = p_user_id;
  delete from auth.users where id = p_user_id;
end $$;
revoke all on function public.remove_member(uuid) from public;
grant execute on function public.remove_member(uuid) to authenticated;
