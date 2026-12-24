-- 044: خروج طالب من المدرسة مع بقاء سجله (حضور، سلوك، درجات)، وإرجاعه لاحقًا.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 043. آمن للتكرار، ولا يحذف أي بيانات.
-- الطالب الخارج يبقى صفه في students بلا فصل، فتخفيه سياسات القراءة الحالية من كل القوائم.
alter table public.students alter column class_id drop not null;
alter table public.students add column if not exists left_at timestamptz;
alter table public.students add column if not exists left_class text;

create or replace function public.student_leave(p_student_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.is_school_manager(), false) then raise exception 'هذه العملية للإدارة فقط'; end if;
  update public.students s
     set left_at = now(), left_class = c.name, class_id = null
    from public.classes c
   where s.id = p_student_id and s.school_id = public.my_school_id() and c.id = s.class_id;
  if not found then raise exception 'الطالب غير موجود في مدرستك'; end if;
end $$;

create or replace function public.student_return(p_student_id uuid, p_class_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(public.is_school_manager(), false) then raise exception 'هذه العملية للإدارة فقط'; end if;
  if not exists (select 1 from public.classes where id = p_class_id and school_id = public.my_school_id()) then
    raise exception 'الفصل غير موجود في مدرستك';
  end if;
  update public.students set class_id = p_class_id, left_at = null, left_class = null
   where id = p_student_id and school_id = public.my_school_id() and class_id is null;
  if not found then raise exception 'الطالب غير موجود في قائمة الخارجين'; end if;
end $$;

create or replace function public.students_left()
returns table (id uuid, full_name text, left_class text, left_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, s.full_name, s.left_class, s.left_at from public.students s
   where s.school_id = public.my_school_id() and s.class_id is null and public.is_school_manager()
   order by s.left_at desc
$$;

revoke all on function public.student_leave(uuid) from public, anon;
revoke all on function public.student_return(uuid, uuid) from public, anon;
revoke all on function public.students_left() from public, anon;
grant execute on function public.student_leave(uuid) to authenticated;
grant execute on function public.student_return(uuid, uuid) to authenticated;
grant execute on function public.students_left() to authenticated;
