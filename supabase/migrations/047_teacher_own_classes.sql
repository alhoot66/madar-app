-- 047: المعلم يرى فصوله هو فقط (إسناد المواد أو حصصه في الجدول المعتمد).
-- نفّذ هذا الملف بعد 046. آمن للتكرار، ولا يحذف أي بيانات.
--
-- المدير والوكيل والمرشد يبقون يرون كل فصول المدرسة وطلابها.
-- استيراد الطلاب وإنشاء فصل يتمان بحساب الإدارة، وسياسة القراءة تسمح للإدارة
-- بقراءة الفصل الجديد دون إعادة قراءة جدول classes، فيبقى الاستيراد يعمل.
-- المعلم لا يقرأ فصلًا إلا إذا أُسند إليه أو ظهرت له حصة فيه في الجدول.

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
       )
  )
$$;
revoke all on function public.can_access_class(uuid) from public;
grant execute on function public.can_access_class(uuid) to authenticated;

drop policy if exists classes_read on public.classes;
create policy classes_read on public.classes for select to authenticated
  using (
    school_id = (select public.my_school_id())
    and (
      (select public.is_school_manager())
      or exists (
        select 1 from public.teacher_assignments a
         where a.class_id = classes.id and a.teacher_id = (select auth.uid())
      )
      or exists (
        select 1 from public.timetable t
         where t.class_id = classes.id and t.teacher_id = (select auth.uid())
      )
    )
  );
