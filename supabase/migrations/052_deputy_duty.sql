-- اختصاص الوكيل: وكيل شؤون الطلاب (students)، وكيل شؤون المعلمين (teachers). آمن للتكرار.
-- الدور يبقى deputy بالصلاحيات نفسها، والفارغ يعني وكيلًا عامًا، فلا يتغير أي حساب موجود.
alter table public.profiles add column if not exists staff_duty text;
alter table public.profiles drop constraint if exists profiles_staff_duty_check;
alter table public.profiles add constraint profiles_staff_duty_check
  check (staff_duty is null or (role = 'deputy' and staff_duty in ('students', 'teachers')));
notify pgrst, 'reload schema';
