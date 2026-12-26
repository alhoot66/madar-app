-- 062: المعلم يصل إلى فصوله وطلابها فقط، من قاعدة البيانات نفسها وليس من الصفحات فقط.
-- نفّذ هذا الملف بعد 059. آمن للتكرار، ولا يحذف أي بيانات. يغني عن 047 (لم يُنفّذ في القاعدة الحقيقية).
--
-- الملف 032 جعل كل معلم يصل إلى كل فصول مدرسته. بعد هذا الملف يصل المعلم إلى الفصل إذا:
--   1) أُسندت إليه مادة فيه، أو
--   2) له حصة فيه في الجدول، أو
--   3) كُلِّف فيه بحصة انتظار اليوم (بتوقيت الرياض)، وينتهي وصوله بانتهاء اليوم.
-- الإدارة (المدير والوكيل والمرشد) تبقى ترى كل المدرسة.
-- الغياب والسلوك والمخالفات والإدارة الصفية وجوال ولي الأمر كلها تعتمد على هذه الدالة، فتتبعها تلقائيًا.

create or replace function public.can_access_class(p_class_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classes c
     where c.id = p_class_id
       and c.school_id = public.my_school_id()
       and (
         public.is_school_manager()
         or exists (
           select 1 from public.teacher_assignments a
            where a.class_id = c.id and a.teacher_id = (select auth.uid())
         )
         or exists (
           select 1 from public.timetable t
            where t.class_id = c.id and t.teacher_id = (select auth.uid())
         )
         or exists (
           select 1 from public.cover_lessons l
            where l.class_id = c.id and l.cover_teacher_id = (select auth.uid())
              and l.day = (now() at time zone 'Asia/Riyadh')::date
         )
       )
  )
$$;
revoke all on function public.can_access_class(uuid) from public, anon;
grant execute on function public.can_access_class(uuid) to authenticated;

-- شرط الإدارة مكتوب مباشرة لأن الدالة لا ترى الفصل لحظة إنشائه (انظر 046_classes_read_fix).
drop policy if exists classes_read on public.classes;
create policy classes_read on public.classes for select to authenticated
  using (
    school_id = (select public.my_school_id())
    and ((select public.is_school_manager()) or public.can_access_class(id))
  );

-- الاختبارات: الجدول واللجان يقرآن لكل المدرسة. الملاحظة للمعلم تكليفه فقط.
-- أرقام الجلوس للإدارة والملاحظ في لجانه. غياب الاختبارات وأعذارها للإدارة فقط.
-- إن أُعيد تنفيذ هذا الملف بعد 065 تبقى الصلاحيات كما في 065 ولا تُفتح من جديد.
drop policy if exists exam_invigilators_read on public.exam_invigilators;
create policy exam_invigilators_read on public.exam_invigilators for select to authenticated
  using (
    school_id = (select public.my_school_id())
    and (
      (select public.is_school_manager())
      or teacher_id = (select auth.uid())
    )
  );

drop policy if exists exam_seats_read on public.exam_seats;
create policy exam_seats_read on public.exam_seats for select to authenticated
  using (
    school_id = (select public.my_school_id())
    and (
      (select public.is_school_manager())
      or exists (
        select 1 from public.exam_invigilators i
         where i.room_id = exam_seats.room_id
           and i.teacher_id = (select auth.uid())
           and i.school_id = exam_seats.school_id
      )
    )
  );

drop policy if exists exam_absences_read on public.exam_absences;
create policy exam_absences_read on public.exam_absences for select to authenticated
  using (
    school_id = (select public.my_school_id())
    and (select public.is_school_manager())
  );
