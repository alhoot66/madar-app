-- رقم جوال ولي الأمر (اختياري) لفتح محادثة واتساب مباشرة.
-- نفّذ هذا الملف بعد 008_delete_account.sql.
--
-- يُحفظ بصيغة دولية أرقامًا فقط، مثل 966501234567.
-- من يصل إلى الطالب (مديرًا كان أو وكيلًا أو معلم فصله) يستطيع كتابة الرقم أو تعديله أو مسحه.

alter table public.students add column if not exists guardian_phone text;
alter table public.students drop constraint if exists students_guardian_phone_chk;
alter table public.students add constraint students_guardian_phone_chk
  check (guardian_phone is null or guardian_phone ~ '^[0-9]{9,15}$');

create or replace function public.set_guardian_phone(p_student_id uuid, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
begin
  if not public.can_access_student(p_student_id) then
    raise exception 'لا تملك صلاحية على هذا الطالب';
  end if;
  if v_phone is not null and v_phone !~ '^[0-9]{9,15}$' then
    raise exception 'رقم الجوال غير صالح';
  end if;
  update public.students set guardian_phone = v_phone
   where id = p_student_id and school_id = public.my_school_id();
end $$;
revoke all on function public.set_guardian_phone(uuid, text) from public;
grant execute on function public.set_guardian_phone(uuid, text) to authenticated;
