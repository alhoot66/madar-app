-- 055: رقم جوال المعلم والوكيل والمرشد، ظاهر للمدير فقط.
-- يحتاج 041. آمن للتكرار، ولا يغيّر أي بيانات موجودة.
--   - جدول مستقل بلا أي صلاحية مباشرة، ولا يصل إليه إلا المدير عبر الدالتين أدناه (مثل 046).
--   - يُحذف الرقم مع صاحبه، وينتقل مع السجل عند ربطه بحساب.

create table if not exists public.staff_phone (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  phone text not null check (phone ~ '^9665[0-9]{8}$')
);
-- بلا سياسات عمدًا: لا يقرأ الجدول أحد مباشرة.
alter table public.staff_phone enable row level security;
revoke all on public.staff_phone from public, anon, authenticated;

create or replace function public.staff_phones()
returns table(user_id uuid, phone text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  return query select t.user_id, t.phone from public.staff_phone t where t.school_id = public.my_school_id();
end $$;
revoke all on function public.staff_phones() from public, anon;
grant execute on function public.staff_phones() to authenticated;

-- حفظ الرقم. القيمة الفارغة تمسحه.
create or replace function public.set_staff_phone(p_user_id uuid, p_phone text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  if not exists (select 1 from public.profiles where user_id = p_user_id and school_id = v_school) then
    raise exception 'الاسم غير موجود في مدرستك';
  end if;
  if v_phone is null then
    delete from public.staff_phone where user_id = p_user_id;
    return;
  end if;
  if v_phone !~ '^9665[0-9]{8}$' then raise exception 'رقم الجوال غير صحيح'; end if;
  insert into public.staff_phone (user_id, school_id, phone) values (p_user_id, v_school, v_phone)
  on conflict (user_id) do update set phone = excluded.phone, school_id = excluded.school_id;
end $$;
revoke all on function public.set_staff_phone(uuid, text) from public, anon;
grant execute on function public.set_staff_phone(uuid, text) to authenticated;

-- madar_move_teacher ينقل السجل إلى الحساب: إن كان للحساب رقم نُبقيه، ويُحذف رقم السجل القديم معه.
create or replace function public.staff_phone_keep_target() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is distinct from old.user_id
     and exists (select 1 from public.staff_phone where user_id = new.user_id) then
    return null;
  end if;
  return new;
end $$;
revoke all on function public.staff_phone_keep_target() from public, anon, authenticated;
drop trigger if exists staff_phone_keep_target on public.staff_phone;
create trigger staff_phone_keep_target before update on public.staff_phone
  for each row execute function public.staff_phone_keep_target();

notify pgrst, 'reload schema';
