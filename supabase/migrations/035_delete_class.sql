-- حذف فصل كامل (للمدير والوكيل)، مع طلابه إن طُلب ذلك.
-- نفّذ هذا الملف بعد 034 (وهو ضمن madar-principal-all.sql).
-- يحذف كل ما يرتبط بالفصل أو بطلابه في أي جدول (حضور، سلوك، درجات، إسناد، جدول حصص...)
-- بالبحث في قيود الربط نفسها، فلا يمنع الحذف جدول جديد يُضاف لاحقًا.

create or replace function public.delete_class(p_class_id uuid, p_with_students boolean default false) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_ids uuid[];
  r record;
begin
  if not public.is_school_manager() then raise exception 'هذه العملية للإدارة فقط'; end if;
  if not exists (select 1 from public.classes where id = p_class_id and school_id = v_school) then
    raise exception 'الفصل غير موجود في مدرستك';
  end if;
  select coalesce(array_agg(id), '{}') into v_ids from public.students where class_id = p_class_id and school_id = v_school;
  if array_length(v_ids, 1) > 0 and not p_with_students then
    raise exception 'في الفصل % طالب. اختر حذفهم مع الفصل.', array_length(v_ids, 1);
  end if;

  -- كل جدول يرتبط بالطلاب: نحذف صفوف طلاب هذا الفصل (العمود الأول في قيد الربط هو رقم الطالب)
  for r in
    select c.conrelid::regclass as tbl, a.attname as col
      from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid = 'public.students'::regclass and c.conrelid <> 'public.students'::regclass
  loop
    execute format('delete from %s where %I = any($1)', r.tbl, r.col) using v_ids;
  end loop;
  delete from public.students where id = any(v_ids);

  -- كل جدول يرتبط بالفصل (إسناد، جدول حصص، انتظار...)
  for r in
    select c.conrelid::regclass as tbl, a.attname as col
      from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid = 'public.classes'::regclass and c.conrelid <> 'public.classes'::regclass
  loop
    execute format('delete from %s where %I = $1', r.tbl, r.col) using p_class_id;
  end loop;
  delete from public.classes where id = p_class_id;
  return coalesce(array_length(v_ids, 1), 0);
end $$;
revoke all on function public.delete_class(uuid, boolean) from public;
grant execute on function public.delete_class(uuid, boolean) to authenticated;
