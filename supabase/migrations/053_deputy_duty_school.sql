-- اختصاص ثالث للوكيل: وكيل الشؤون المدرسية والتعليمية (school). آمن للتكرار، ويُنفَّذ بعد 052.
-- الدور يبقى deputy بالصلاحيات نفسها، ولا يتغير أي حساب موجود.
alter table public.profiles drop constraint if exists profiles_staff_duty_check;
alter table public.profiles add constraint profiles_staff_duty_check
  check (staff_duty is null or (role = 'deputy' and staff_duty in ('students', 'teachers', 'school')));
notify pgrst, 'reload schema';
