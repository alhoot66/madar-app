-- «المتابعة الإدارية»: من رصد الحضور اليوم، وآخر نشاط لكل معلم.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 020 و021. آمن للتكرار.
--
-- بعد هذا الملف:
--   - كل صف غياب يحفظ من سجّله (recorded_by) ومتى (recorded_at) تلقائيًا على الخادم،
--     حتى لو لم يرسلهما التطبيق، ولا يمكن تزويرهما من الجهاز.
--   - الصفوف القديمة تبقى recorded_at فارغة (لا نعرف وقتها).
-- لا يغيّر من يقرأ أو يكتب: القراءة ما زالت حسب سياسات 020.

alter table public.attendance add column if not exists recorded_by uuid;
alter table public.attendance add column if not exists recorded_at timestamptz;
alter table public.attendance alter column recorded_at set default now();
create index if not exists attendance_school_recorder_idx on public.attendance (school_id, recorded_by, day desc);
create index if not exists behavior_school_recorder_idx on public.behavior (school_id, recorded_by, created_at desc);

create or replace function public.attendance_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then new.recorded_by := auth.uid(); end if;
  new.recorded_at := now();
  return new;
end $$;
revoke all on function public.attendance_stamp() from public;

drop trigger if exists attendance_stamp on public.attendance;
create trigger attendance_stamp before insert or update on public.attendance
  for each row execute function public.attendance_stamp();
