-- «الجرس المدرسي»: أوقات الحصص والفسح لكل مدرسة.
-- نفّذ هذا الملف في Supabase ← SQL Editor. آمن للتكرار: يمكن تنفيذه أكثر من مرة.
--
-- بعد هذا الملف:
--   - كل مدرسة لها إعداد واحد: لكل مرحلة بداية ونهاية كل حصة وفسحة، بتوقيتين شتوي وصيفي، وأيهما المعمول به الآن.
--   - كل أعضاء المدرسة يقرؤونه (لتظهر الأوقات الصحيحة في «اليوم» و«جدول حصصي»).
--   - المدير والوكيل فقط يعدّلونه.
-- settings: {"active":"winter","winter":[{"name":"ابتدائي","rows":[{"kind":"period","start":"07:00","end":"07:45"},{"kind":"break",...}]},...],"summer":[...]}

create table if not exists public.school_bell (
  school_id uuid primary key references public.schools(id) on delete cascade,
  settings jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
alter table public.school_bell enable row level security;

drop policy if exists school_bell_read on public.school_bell;
create policy school_bell_read on public.school_bell for select to authenticated
  using (school_id = (select public.my_school_id()));
drop policy if exists school_bell_manager_insert on public.school_bell;
create policy school_bell_manager_insert on public.school_bell for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
drop policy if exists school_bell_manager_update on public.school_bell;
create policy school_bell_manager_update on public.school_bell for update to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()))
  with check (school_id = (select public.my_school_id()));
