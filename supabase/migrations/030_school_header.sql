-- 030: ترويسة الصفحة الرئيسية: «إدارة التعليم بـ...»، وتبديل نوع المدرسة (بنين/بنات) بضغطة من الرئيسية.
alter table public.schools add column if not exists edu_office text check (char_length(edu_office) <= 120);

create or replace function public.set_school_header(p_edu_office text, p_school_type text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  if p_school_type is not null and p_school_type not in ('boys', 'girls') then raise exception 'نوع المدرسة غير صحيح'; end if;
  update public.schools
     set edu_office = coalesce(nullif(trim(p_edu_office), ''), edu_office),
         school_type = coalesce(p_school_type, school_type)
   where id = public.my_school_id();
end $$;
revoke all on function public.set_school_header(text, text) from public;
grant execute on function public.set_school_header(text, text) to authenticated;
