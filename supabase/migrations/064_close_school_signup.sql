-- 064: إيقاف تسجيل المدارس الجديدة حتى توافق إدارة التعليم على مدار.
-- آمن للتكرار، ولا يغيّر أي بيانات ولا أي مدرسة مسجلة.
-- لإعادة الفتح: أعد تنفيذ 002_register_school.sql، واجعل SCHOOL_SIGNUP_OPEN = true في lib/school-signup.ts.

create or replace function public.register_school(
  p_school_name text,
  p_principal_name text,
  p_phone text,
  p_email text,
  p_school_type text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'تسجيل المدارس الجديدة متوقف حاليًا.';
end $$;

revoke all on function public.register_school(text, text, text, text, text) from public, anon;
grant execute on function public.register_school(text, text, text, text, text) to authenticated;
