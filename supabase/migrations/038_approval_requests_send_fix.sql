-- إصلاح «إرسال إلى الإدارة» في صفحة طلب اعتماد (طلباتي). آمن للتكرار.
-- الجدول approval_requests كان موجودًا قبل 021 بأعمدة قديمة؛ إن كان فيها عمود
-- إلزامي (not null) لا يعرفه التطبيق ولا قيمة افتراضية له، يُرفض كل طلب.
-- هنا نجعل تلك الأعمدة القديمة اختيارية، ونضيف قيمًا افتراضية للمدرسة والمرسل.
do $$
declare r record;
begin
  for r in
    select column_name from information_schema.columns
     where table_schema = 'public' and table_name = 'approval_requests'
       and is_nullable = 'NO' and column_default is null
       and column_name not in ('id', 'school_id')
  loop
    execute format('alter table public.approval_requests alter column %I drop not null', r.column_name);
  end loop;
end $$;
alter table public.approval_requests alter column school_id set default public.my_school_id();
alter table public.approval_requests alter column requested_by set default auth.uid();
alter table public.approval_requests alter column status set default 'pending';
alter table public.approval_requests alter column created_at set default now();
