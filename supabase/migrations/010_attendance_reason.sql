-- سبب الغياب أو التأخر (اختياري): يكتبه المعلم عند التسجيل ويظهر في التقرير الشهري.
-- نفّذ هذا الملف بعد 009_guardian_phone.sql. لا يغيّر الصلاحيات: سياسات attendance الحالية تكفي.

alter table public.attendance add column if not exists reason text;
alter table public.attendance drop constraint if exists attendance_reason_len_chk;
alter table public.attendance add constraint attendance_reason_len_chk
  check (reason is null or char_length(reason) <= 200);
