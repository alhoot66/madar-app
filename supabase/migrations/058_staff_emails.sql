-- 058: بريد دخول كل معلم ووكيل ومرشد، ظاهر للمدير فقط في صفحة «المعلمون».
-- آمن للتكرار، ولا يغيّر أي بيانات. إضافة البريد وكلمة المرور الجديدة في الدالة bulk-create-staff.
create or replace function public.staff_emails()
returns table(user_id uuid, email text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  return query
    select p.user_id, u.email::text
      from public.profiles p join auth.users u on u.id = p.user_id
     where p.school_id = public.my_school_id() and coalesce(u.email, '') <> '';
end $$;
revoke all on function public.staff_emails() from public, anon;
grant execute on function public.staff_emails() to authenticated;

notify pgrst, 'reload schema';
