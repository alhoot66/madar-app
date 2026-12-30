-- 069: اسم الوكيل في «بيانات المدرسة»، ليُكتب في توقيعات كشوف الدرجات كما يُكتب اسم المدير. اختياري، وآمن للتكرار.
alter table public.schools add column if not exists deputy_name text;

create or replace function public.set_deputy_name(p_name text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  if length(trim(coalesce(p_name, ''))) > 120 then raise exception 'اسم الوكيل طويل جدًا'; end if;
  update public.schools set deputy_name = nullif(trim(coalesce(p_name, '')), '') where id = public.my_school_id();
end $$;
revoke all on function public.set_deputy_name(text) from public, anon;
grant execute on function public.set_deputy_name(text) to authenticated;
