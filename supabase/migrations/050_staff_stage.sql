-- مرحلة الوكيل والمرشد الطلابي: وكيل ابتدائي، مرشد متوسط، وهكذا. آمن للتكرار.
-- الدور يبقى deputy أو counselor، والمرحلة في عمود مستقل.
-- الفارغ يعني كل المراحل، فلا يتغير أي حساب موجود.
alter table public.profiles add column if not exists staff_stage text;
alter table public.profiles drop constraint if exists profiles_staff_stage_check;
alter table public.profiles add constraint profiles_staff_stage_check
  check (staff_stage is null or (role in ('deputy', 'counselor') and staff_stage in ('ابتدائي', 'متوسط', 'ثانوي')));
