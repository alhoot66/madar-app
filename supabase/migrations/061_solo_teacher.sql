-- 061: معلم بلا مدرسة: يسجّل وحده في «مدار للمعلمين» ويضيف فصوله وطلابه بنفسه.
-- نفّذه بعد 060. آمن للتكرار، ولا يغيّر أي مدرسة أو حساب موجود.
--   1) له مساحة خاصة (صف في schools بعلامة solo) هو صاحبها الوحيد، فتعزله سياسات المدارس نفسها عن غيره.
--   2) لا تظهر مساحته في البحث عن المدارس، ولا يمكن لأحد طلب الانضمام إليها.
--   3) يبدأ بفصل تجريبي بأسماء غير حقيقية، يحذفه متى شاء.

alter table public.schools add column if not exists solo boolean not null default false;

create or replace function public.register_solo(p_full_name text, p_type text default 'boys') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := regexp_replace(trim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
  v_girls boolean := p_type = 'girls';
  v_school uuid;
  v_class uuid;
begin
  if not exists (select 1 from auth.users where id = v_uid and coalesce(email, '') <> '') then raise exception 'سجّل بالبريد وكلمة المرور أولًا'; end if;
  if exists (select 1 from public.profiles where user_id = v_uid) then raise exception 'هذا الحساب مسجّل من قبل. ادخل به من صفحة الدخول'; end if;
  if length(v_name) not between 3 and 120 then raise exception 'اكتب اسمك'; end if;
  if p_type is null or p_type not in ('boys', 'girls') then raise exception 'اختر بنين أو بنات'; end if;
  insert into public.schools(name, school_type, solo) values ('فصول ' || v_name, p_type, true) returning id into v_school;
  insert into public.profiles(user_id, school_id, full_name, role) values (v_uid, v_school, v_name, 'admin');
  delete from public.staff_signups where user_id = v_uid;
  insert into public.classes(school_id, name, stage) values (v_school, 'فصل تجريبي', 'ابتدائي') returning id into v_class;
  insert into public.students(school_id, class_id, full_name)
  select v_school, v_class, case when v_girls then 'طالبة تجريبية ' else 'طالب تجريبي ' end || lpad(n::text, 2, '0') from generate_series(1, 12) n;
  return v_school;
end $$;
revoke all on function public.register_solo(text, text) from public, anon;
grant execute on function public.register_solo(text, text) to authenticated;

create or replace function public.search_schools(p_query text) returns table(id uuid, name text, school_type text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.school_type::text from public.schools s
   where not s.solo
     and length(public.madar_norm_name(p_query)) >= 3
     and position(public.madar_norm_name(p_query) in public.madar_norm_name(s.name)) > 0
   order by s.name limit 8
$$;
revoke all on function public.search_schools(text) from public;
grant execute on function public.search_schools(text) to anon, authenticated;

create or replace function public.staff_signup_not_solo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.schools where id = new.school_id and solo) then raise exception 'اختر المدرسة من القائمة'; end if;
  return new;
end $$;
revoke all on function public.staff_signup_not_solo() from public, anon, authenticated;
drop trigger if exists staff_signup_not_solo on public.staff_signups;
create trigger staff_signup_not_solo before insert or update on public.staff_signups
  for each row execute function public.staff_signup_not_solo();

notify pgrst, 'reload schema';
