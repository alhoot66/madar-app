-- إضافة الفصول والطلاب للمدير والوكيل فقط.
-- نفّذ هذا الملف بعد 012_curriculum_islamic_ge3.sql.
--
-- بعده: المدير/الوكيل يضيفون الفصول والطلاب، والمعلم يرى طلاب فصوله المسندة إليه
-- (للغياب والسلوك والخطة) ولا يستطيع إضافة طلاب أو حذفهم.
drop policy if exists students_insert on public.students;
create policy students_manager_insert on public.students for insert to authenticated
  with check (school_id = (select public.my_school_id())
              and (select public.is_school_manager())
              and exists (select 1 from public.classes c where c.id = class_id and c.school_id = school_id));
