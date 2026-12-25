-- 036: -- إصلاح: استيراد الطلاب كان يفشل بـ "new row violates row-level security policy for table classes".
-- السبب: سياسة القراءة تستدعي can_access_class(id) التي لا ترى الفصل الجديد أثناء إنشائه.
-- بعد 032 صارت can_access_class تعني "فصل من مدرستي" فقط، فنكتب الشرط مباشرة.
drop policy if exists classes_read on public.classes;
create policy classes_read on public.classes for select to authenticated
  using (school_id = (select public.my_school_id()));

