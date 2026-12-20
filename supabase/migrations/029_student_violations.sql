-- «السلوك والمواظبة»: مخالفات الطلاب حسب لائحة السلوك (الدرجات 1–5)، كما في نسخة مدار السابقة.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 020_principal_followup.sql. آمن للتكرار.
--
-- بعد هذا الملف:
--   - المدير والوكيل يسجلون مخالفات أي طالب في مدرستهم، ويعدّلون حالة إشعار ولي الأمر، ويحذفون.
--   - المعلم يسجّل مخالفة لطلاب فصوله المسندة إليه فقط، ويقرأ مخالفاتهم.
--   - يُحفظ مع كل مخالفة: رقم التكرار والحسم والإجراء الواجب وقت التسجيل.

create table if not exists public.student_violations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  degree smallint not null check (degree between 1 and 5),
  violation text not null check (char_length(violation) <= 300),
  day date not null,
  occurrence smallint not null default 1 check (occurrence >= 1),
  deduction smallint not null default 0 check (deduction >= 0),
  procedure text check (procedure is null or char_length(procedure) <= 1000),
  notes text check (notes is null or char_length(notes) <= 500),
  notified boolean not null default false,
  recorded_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists student_violations_school_day_idx on public.student_violations (school_id, day desc);
create index if not exists student_violations_student_idx on public.student_violations (student_id);
alter table public.student_violations enable row level security;

drop policy if exists student_violations_read on public.student_violations;
create policy student_violations_read on public.student_violations for select to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
drop policy if exists student_violations_insert on public.student_violations;
create policy student_violations_insert on public.student_violations for insert to authenticated
  with check (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
drop policy if exists student_violations_manager_update on public.student_violations;
create policy student_violations_manager_update on public.student_violations for update to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()))
  with check (school_id = (select public.my_school_id()));
drop policy if exists student_violations_manager_delete on public.student_violations;
create policy student_violations_manager_delete on public.student_violations for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
