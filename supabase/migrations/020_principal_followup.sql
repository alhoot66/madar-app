-- «متابعة الطلاب والسلوك والمواظبة» في لوحة المدير.
-- نفّذ هذا الملف في Supabase ← SQL Editor. آمن للتكرار: يمكن تنفيذه أكثر من مرة.
--
-- بعد هذا الملف:
--   - المدير والوكيل يقرؤون غياب وسلوك كل طلاب مدرستهم فقط.
--   - المعلم يقرأ طلاب فصوله المسندة إليه فقط (كما في 007).
--   - الوكيل يقرأ أسماء حسابات مدرسته (لعرض اسم من سجّل الملاحظة).
-- لا يغيّر صلاحيات الكتابة.

-- 1) هل يستطيع المستخدم الحالي الوصول إلى هذا الطالب؟ (نفس تعريف 007)
create or replace function public.can_access_student(p_student_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.students s
     where s.id = p_student_id
       and s.school_id = public.my_school_id()
       and public.can_access_class(s.class_id)
  )
$$;
revoke all on function public.can_access_student(uuid) from public;
grant execute on function public.can_access_student(uuid) to authenticated;

-- 2) قراءة الغياب والسلوك (تُعاد كما هي إن كانت موجودة)
alter table public.attendance enable row level security;
alter table public.behavior enable row level security;
create index if not exists attendance_school_day_idx on public.attendance (school_id, day);
create index if not exists behavior_school_created_idx on public.behavior (school_id, created_at desc);

drop policy if exists attendance_read on public.attendance;
create policy attendance_read on public.attendance for select to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id));

drop policy if exists behavior_read on public.behavior;
create policy behavior_read on public.behavior for select to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id));

-- 3) المدير والوكيل يقرؤون حسابات مدرستهم (قراءة فقط)
drop policy if exists profiles_manager_read on public.profiles;
create policy profiles_manager_read on public.profiles for select to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
