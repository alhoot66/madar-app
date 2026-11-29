-- الخطة التعليمية الأسبوعية للمعلم: لكل يوم موضوع الدرس والأهداف والواجب.
-- نفّذ هذا الملف بعد 009_schedule.sql.
-- المعلم يرى ويعدّل خططه فقط، والمدير والوكيل يقرؤون خطط المدرسة.

create table if not exists public.lesson_plan_days (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  teacher_id uuid not null,
  group_label text not null default '',            -- مثل: الثالث متوسط
  week smallint not null check (week between 1 and 40),
  day smallint not null check (day between 0 and 4), -- 0 = الأحد ... 4 = الخميس
  hijri_date text not null default '',
  topic text not null default '',
  objectives text not null default '',
  homework text not null default '',
  notes text not null default '',
  updated_at timestamptz not null default now(),
  unique (teacher_id, group_label, week, day),
  foreign key (teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade
);
alter table public.lesson_plan_days enable row level security;

create policy plans_read on public.lesson_plan_days for select to authenticated
  using (school_id = (select public.my_school_id())
         and (teacher_id = (select auth.uid()) or (select public.is_school_manager())));
create policy plans_insert on public.lesson_plan_days for insert to authenticated
  with check (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));
create policy plans_update on public.lesson_plan_days for update to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()))
  with check (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));
create policy plans_delete on public.lesson_plan_days for delete to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));
