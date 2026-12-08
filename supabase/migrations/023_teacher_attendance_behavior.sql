-- واجهة المعلم: رصد الحضور والسلوك، وسبب الغياب، ورقم ولي الأمر.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 020 و021 و022. آمن للتكرار.
-- يجمع ما كان في ملفات 007 و009 و010 من الفروع غير المدموجة، فلا حاجة لتنفيذها.
--
-- بعد هذا الملف:
--   - المعلم يرصد حضور وسلوك طلاب فصوله المسندة إليه فقط، والإدارة لكل طلاب المدرسة.
--   - ملاحظة السلوك يحذفها من كتبها أو الإدارة.
--   - رقم جوال ولي الأمر يكتبه من يصل إلى الطالب، عبر set_guardian_phone فقط.
--   - لا أحد يكتب في مدرسة أخرى.

-- 1) الحضور: الكتابة والتعديل (القراءة في 020)
drop policy if exists attendance_insert on public.attendance;
create policy attendance_insert on public.attendance for insert to authenticated
  with check (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
drop policy if exists attendance_update on public.attendance;
create policy attendance_update on public.attendance for update to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id))
  with check (school_id = (select public.my_school_id()) and public.can_access_student(student_id));

-- سبب الغياب أو التأخر (اختياري)
alter table public.attendance add column if not exists reason text;
alter table public.attendance drop constraint if exists attendance_reason_len_chk;
alter table public.attendance add constraint attendance_reason_len_chk
  check (reason is null or char_length(reason) <= 200) not valid;

-- 2) السلوك: الكتابة باسم المستخدم نفسه، والحذف لصاحبه أو الإدارة
drop policy if exists behavior_insert on public.behavior;
create policy behavior_insert on public.behavior for insert to authenticated
  with check (school_id = (select public.my_school_id())
              and recorded_by = (select auth.uid())
              and public.can_access_student(student_id));
drop policy if exists behavior_delete on public.behavior;
create policy behavior_delete on public.behavior for delete to authenticated
  using (school_id = (select public.my_school_id())
         and (recorded_by = (select auth.uid()) or (select public.is_school_manager())));

-- 3) رقم جوال ولي الأمر (أرقام فقط بصيغة دولية مثل 966501234567)
alter table public.students add column if not exists guardian_phone text;
alter table public.students drop constraint if exists students_guardian_phone_chk;
alter table public.students add constraint students_guardian_phone_chk
  check (guardian_phone is null or guardian_phone ~ '^[0-9]{9,15}$') not valid;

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
