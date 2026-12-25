-- 032: قرار المستخدم (2026-12-20): كل معلم يرى كل فصول مدرسته وطلابها فور إضافتهم، بلا خطوة إسناد.
-- «توزيع الفصول والمواد» يبقى للجدول فقط. ولا يرى أحد بيانات مدرسة أخرى.
create or replace function public.can_access_class(p_class_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classes c
     where c.id = p_class_id
       and c.school_id = public.my_school_id()
  )
$$;
revoke all on function public.can_access_class(uuid) from public;
grant execute on function public.can_access_class(uuid) to authenticated;
