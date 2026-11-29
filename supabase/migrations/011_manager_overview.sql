-- لوحة المدير: رؤية كل معلمي المدرسة وجداولهم وعناوين دروسهم.
-- نفّذ هذا الملف بعد 010_lesson_plans.sql.
-- المدير يقرأ حسابات مدرسته أصلًا؛ هذا يضيف قراءة الوكيل أيضًا (قراءة فقط).
create policy profiles_manager_read on public.profiles for select to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
