-- غياب الطلاب يصل المدير مباشرة: تفعيل Supabase Realtime على جدول الحضور.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 020. آمن للتكرار.
--
-- بعد هذا الملف:
--   - كل ما رصد معلم غيابًا أو تأخرًا يظهر فورًا في لوحة المدير والوكيل، مع تنبيه.
--   - لا يغيّر الصلاحيات: Realtime يتبع سياسات القراءة نفسها (020)، فلا يرى أحد إلا مدرسته.

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'attendance') then
    alter publication supabase_realtime add table public.attendance;
  end if;
end $$;
