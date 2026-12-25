-- 046: إصلاح قراءة الفصول.
-- نفّذ هذا الملف بعد 045. آمن للتكرار، ولا يحذف أي بيانات.
--
-- سياسة القراءة الحالية تستدعي can_access_class(id)، والدالة تعيد قراءة جدول classes.
-- عند إنشاء فصل ثم طلب الصف الجديد (استيراد الطلاب يفعل ذلك)، الصف الجديد لا يظهر بعد
-- لفحص القراءة، فيفشل الطلب بـ:
--   new row violates row-level security policy for table "classes"
-- وقد تظهر قائمة الفصول فارغة أو ناقصة إذا فشل فحص القراءة.
-- بعد 032 صار معنى can_access_class هو "فصل من مدرستي فقط"، فنكتب الشرط مباشرة.

drop policy if exists classes_read on public.classes;
create policy classes_read on public.classes for select to authenticated
  using (school_id = (select public.my_school_id()));
