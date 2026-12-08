-- الغياب والسلوك: صلاحيات القراءة والكتابة حسب الفصل.
-- نفّذ هذا الملف بعد 006_teacher_assignments.sql.
--
-- بعد هذا الملف:
--   - المدير والوكيل يسجلون ويقرؤون غياب وسلوك كل طلاب المدرسة.
--   - المعلم يسجل ويقرأ لطلاب الفصول المسندة إليه فقط.
--   - لا أحد يرى بيانات مدرسة أخرى.

-- 1) هل يستطيع المستخدم الحالي الوصول إلى هذا الطالب؟ (عبر فصله)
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

-- 2) الغياب: صف واحد لكل طالب في اليوم الواحد، ويقبل التعديل (upsert).
alter table public.attendance add column if not exists recorded_by uuid;
create index if not exists attendance_school_day_idx on public.attendance (school_id, day);

create policy attendance_read on public.attendance for select to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
create policy attendance_insert on public.attendance for insert to authenticated
  with check (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
create policy attendance_update on public.attendance for update to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id))
  with check (school_id = (select public.my_school_id()) and public.can_access_student(student_id));

-- 3) السلوك: يسجله من يصل إلى الطالب، ويحذفه صاحبه أو الإدارة.
create index if not exists behavior_student_idx on public.behavior (student_id, created_at desc);

create policy behavior_read on public.behavior for select to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
create policy behavior_insert on public.behavior for insert to authenticated
  with check (school_id = (select public.my_school_id())
              and recorded_by = (select auth.uid())
              and public.can_access_student(student_id));
create policy behavior_delete on public.behavior for delete to authenticated
  using (school_id = (select public.my_school_id())
         and (recorded_by = (select auth.uid()) or (select public.is_school_manager())));
