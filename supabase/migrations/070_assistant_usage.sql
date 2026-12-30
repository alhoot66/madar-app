-- 070: عدّاد أسئلة «مساعد مدار»، ليبقى الاستخدام والتكلفة ضمن حد يومي.
-- لا يُحفظ السؤال ولا اسم السائل: بصمة تتغير كل يوم، وعدد. لا يصل إليه أي مستخدم، بل دالة المساعد على الخادم فقط.
-- لا يغيّر أي بيانات موجودة. آمن للتكرار.
create table if not exists public.assistant_usage (
  day date not null default (now() at time zone 'Asia/Riyadh')::date,
  key text not null,
  n integer not null default 0,
  primary key (day, key)
);
alter table public.assistant_usage enable row level security; -- بلا سياسات: مغلق على الجميع
revoke all on public.assistant_usage from public, anon, authenticated;

-- يحجز سؤالًا واحدًا. يعيد: ok، أو key (وصل الشخص إلى حده)، أو group (وصل الجميع إلى الحد).
create or replace function public.assistant_take(p_key text, p_key_max integer, p_group text, p_group_max integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  d date := (now() at time zone 'Asia/Riyadh')::date;
begin
  delete from public.assistant_usage where day < d - 31;
  insert into public.assistant_usage as u (day, key, n) values (d, p_key, 1)
    on conflict (day, key) do update set n = u.n + 1 where u.n < p_key_max;
  if not found then return 'key'; end if;
  insert into public.assistant_usage as u (day, key, n) values (d, p_group, 1)
    on conflict (day, key) do update set n = u.n + 1 where u.n < p_group_max;
  if not found then return 'group'; end if;
  return 'ok';
end $$;
revoke all on function public.assistant_take(text, integer, text, integer) from public, anon, authenticated;
grant execute on function public.assistant_take(text, integer, text, integer) to service_role;
