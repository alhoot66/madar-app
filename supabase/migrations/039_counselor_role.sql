-- نوع حساب جديد: «المرشد الطلابي» (counselor). آمن للتكرار.
-- نفّذ هذا الملف في Supabase ← SQL Editor.
-- صلاحياته مثل الوكيل: يدخل واجهة الإدارة، ويرى الفصول والطلاب والسلوك والمواظبة.

-- 1) السماح بالدور الجديد في جدول الحسابات (نحذف قيد الدور القديم أيًا كان اسمه).
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.profiles'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.profiles add constraint profiles_role_check check (role in ('admin', 'deputy', 'counselor', 'teacher'));

-- 2) ورموز الدعوة أيضًا.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.teacher_invites'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.teacher_invites drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.teacher_invites add constraint teacher_invites_role_check check (role in ('teacher', 'deputy', 'counselor'));

-- 3) المرشد من «إدارة المدرسة» مثل الوكيل.
create or replace function public.is_school_manager() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where user_id = (select auth.uid()) and active and role in ('admin', 'deputy', 'counselor'))
$$;
revoke all on function public.is_school_manager() from public;
grant execute on function public.is_school_manager() to authenticated;
