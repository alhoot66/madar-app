-- «المتابعة الإدارية للمعلمين»: حضور المعلمين وتأخرهم وخروجهم المبكر والمناوبة والملاحظات.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 025_cover_lessons.sql. آمن للتكرار.
--
-- بعد هذا الملف:
--   - المدير والوكيل يسجلون لكل معلم: عدم الحضور، التأخر عن الدوام أو الحصة، الخروج المبكر،
--     عدم حضور المناوبة أو التأخر عنها، عدم المشاركة، ملاحظة إيجابية، أو أخرى.
--   - المعلم يقرأ ما سُجّل عليه فقط، ولا يعدّل شيئًا.
--   - تسجيل المعلم غائبًا من «لوحة اليوم» يضيفه أيضًا إلى غياب المعلمين (025)، فتظهر حصصه في «حصص الانتظار».

create table if not exists public.teacher_notes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null,
  day date not null,
  at_time text check (at_time is null or at_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  kind text not null check (kind in ('absent','late_start','late_class','early_leave','duty_absent','duty_late','no_participation','positive','other')),
  details text check (details is null or char_length(details) <= 500),
  recorded_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade
);
create index if not exists teacher_notes_school_day_idx on public.teacher_notes (school_id, day);
create index if not exists teacher_notes_teacher_idx on public.teacher_notes (teacher_id, day);
alter table public.teacher_notes enable row level security;

drop policy if exists teacher_notes_read on public.teacher_notes;
create policy teacher_notes_read on public.teacher_notes for select to authenticated
  using (school_id = (select public.my_school_id())
         and ((select public.is_school_manager()) or teacher_id = (select auth.uid())));
drop policy if exists teacher_notes_manager_insert on public.teacher_notes;
create policy teacher_notes_manager_insert on public.teacher_notes for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
drop policy if exists teacher_notes_manager_update on public.teacher_notes;
create policy teacher_notes_manager_update on public.teacher_notes for update to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()))
  with check (school_id = (select public.my_school_id()));
drop policy if exists teacher_notes_manager_delete on public.teacher_notes;
create policy teacher_notes_manager_delete on public.teacher_notes for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
