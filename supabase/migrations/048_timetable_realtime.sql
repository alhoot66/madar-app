-- 048: جدول الحصص يصل المعلم مباشرة بعد اعتماد الإدارة.
-- نفّذ هذا الملف بعد 047. آمن للتكرار، ولا يحذف أي بيانات.
--
-- Realtime يتبع سياسات القراءة: المعلم يستقبل صفوفه هو فقط.
-- REPLICA IDENTITY FULL حتى يصل حدث الحذف ومعه teacher_id، لأن الاعتماد يمسح الجدول ثم يكتبه.

alter table public.timetable replica identity full;
alter table public.teacher_blocked_periods replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables
                    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'timetable') then
      alter publication supabase_realtime add table public.timetable;
    end if;
    if not exists (select 1 from pg_publication_tables
                    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'teacher_blocked_periods') then
      alter publication supabase_realtime add table public.teacher_blocked_periods;
    end if;
  end if;
end $$;
