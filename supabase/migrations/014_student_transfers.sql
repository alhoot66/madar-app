-- سجل نقل الطلاب بين الفصول، يُكتب تلقائيًا عند تغيير فصل الطالب.
-- نفّذ هذا الملف بعد 013_managers_add_students.sql.
-- المدير والوكيل يريان كل الحركات، والمعلم يرى الحركات من فصوله وإليها (حتى يعرف أين ذهب الطالب).

create table if not exists public.student_transfers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  student_id uuid references public.students(id) on delete set null,
  student_name text not null,
  from_class_id uuid,
  from_class_name text not null,
  to_class_id uuid,
  to_class_name text not null,
  moved_by uuid,
  moved_at timestamptz not null default now()
);
create index if not exists student_transfers_from_idx on public.student_transfers (from_class_id, moved_at desc);
create index if not exists student_transfers_to_idx on public.student_transfers (to_class_id, moved_at desc);
alter table public.student_transfers enable row level security;

create policy transfers_read on public.student_transfers for select to authenticated
  using (school_id = (select public.my_school_id())
         and ((select public.is_school_manager())
              or (from_class_id is not null and public.can_access_class(from_class_id))
              or (to_class_id is not null and public.can_access_class(to_class_id))));

create or replace function public.log_student_transfer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_from text; v_to text;
begin
  if new.class_id is distinct from old.class_id then
    select name into v_from from public.classes where id = old.class_id;
    select name into v_to from public.classes where id = new.class_id;
    insert into public.student_transfers(school_id, student_id, student_name, from_class_id, from_class_name, to_class_id, to_class_name, moved_by)
    values (new.school_id, new.id, new.full_name, old.class_id, coalesce(v_from, ''), new.class_id, coalesce(v_to, ''), (select auth.uid()));
  end if;
  return new;
end $$;
drop trigger if exists students_log_transfer on public.students;
create trigger students_log_transfer after update of class_id on public.students
  for each row execute function public.log_student_transfer();
