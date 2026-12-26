-- 065: صلاحيات الاختبارات وإعادة توزيع أرقام الجلوس في معاملة واحدة.
-- نفّذ هذا الملف بعد 042_exams.sql (وبعد 062 إن كان منفَّذًا). آمن للتكرار، ولا يحذف بيانات قائمة.
-- الملفان 042 و065 ضمن madar-principal-all.sql.
--
-- الصلاحيات بعد هذا الملف:
--   - الإدارة (المدير والوكيل والمرشد عبر is_school_manager) تقرأ وتعدّل كل جداول الاختبارات.
--   - أعضاء المدرسة يقرؤون فترات الاختبارات والجدول واللجان (جدول معلن يحتاجه المعلم في «ملاحظتي»).
--   - المعلم يقرأ صفوف ملاحظته هو فقط، لا جدول ملاحظة المدرسة كلها.
--   - المعلم الملاحظ يقرأ أرقام جلوس لجانه التي كُلِّف فيها فقط، ولا يقرأ كشف الجلوس كاملًا.
--   - غياب الاختبارات وأسبابه وأعذاره ومواعيد البديل للإدارة فقط.
--
-- إعادة التوزيع: الدالة replace_exam_seats تحذف مقاعد الفترة وتدرج التوزيع الجديد في معاملة واحدة.
-- إن فشل الإدراج أو التحقق تُلغى العملية كلها، وتبقى أرقام الجلوس السابقة كما هي.

-- 1) هل المستخدم الحالي ملاحظ في هذه اللجنة؟ دالة ثابتة حتى لا تعتمد سياسة المقاعد على صلاحية قراءة صفوف الملاحظة.
create or replace function public.is_exam_room_invigilator(p_room_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.exam_invigilators i
     where i.room_id = p_room_id
       and i.teacher_id = (select auth.uid())
       and i.school_id = public.my_school_id()
  )
$$;
revoke all on function public.is_exam_room_invigilator(uuid) from public, anon;
grant execute on function public.is_exam_room_invigilator(uuid) to authenticated;

-- 2) سياسات القراءة
alter table public.exam_terms enable row level security;
alter table public.exam_sessions enable row level security;
alter table public.exam_rooms enable row level security;
alter table public.exam_seats enable row level security;
alter table public.exam_invigilators enable row level security;
alter table public.exam_absences enable row level security;

drop policy if exists exam_terms_read on public.exam_terms;
create policy exam_terms_read on public.exam_terms for select to authenticated
  using (school_id = (select public.my_school_id()));
drop policy if exists exam_sessions_read on public.exam_sessions;
create policy exam_sessions_read on public.exam_sessions for select to authenticated
  using (school_id = (select public.my_school_id()));
drop policy if exists exam_rooms_read on public.exam_rooms;
create policy exam_rooms_read on public.exam_rooms for select to authenticated
  using (school_id = (select public.my_school_id()));

drop policy if exists exam_invigilators_read on public.exam_invigilators;
create policy exam_invigilators_read on public.exam_invigilators for select to authenticated
  using (
    school_id = (select public.my_school_id())
    and (
      (select public.is_school_manager())
      or teacher_id = (select auth.uid())
    )
  );

drop policy if exists exam_seats_read on public.exam_seats;
create policy exam_seats_read on public.exam_seats for select to authenticated
  using (
    school_id = (select public.my_school_id())
    and (
      (select public.is_school_manager())
      or public.is_exam_room_invigilator(room_id)
    )
  );

drop policy if exists exam_absences_read on public.exam_absences;
create policy exam_absences_read on public.exam_absences for select to authenticated
  using (
    school_id = (select public.my_school_id())
    and (select public.is_school_manager())
  );

-- سياسات التعديل تبقى للإدارة (كما في 042). نعيد إنشاءها حتى يثبت الملف وحده الصلاحيات.
do $$
declare t text;
begin
  foreach t in array array['exam_terms', 'exam_sessions', 'exam_rooms', 'exam_seats', 'exam_invigilators', 'exam_absences'] loop
    execute format('drop policy if exists %I on public.%I', t || '_manage', t);
    execute format('create policy %I on public.%I for all to authenticated using (school_id = (select public.my_school_id()) and (select public.is_school_manager())) with check (school_id = (select public.my_school_id()) and (select public.is_school_manager()))', t || '_manage', t);
  end loop;
end $$;

-- 3) إعادة توزيع أرقام الجلوس ذرّيًا. p_seats مصفوفة [{room_id, student_id, seat_no}, ...].
create or replace function public.replace_exam_seats(p_term_id uuid, p_seats jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_term uuid;
  v_n int := 0;
  v_len int;
begin
  if v_school is null or not coalesce(public.is_school_manager(), false) then
    raise exception 'توزيع أرقام الجلوس لإدارة المدرسة فقط';
  end if;
  if p_term_id is null then
    raise exception 'فترة الاختبارات غير محددة';
  end if;
  if p_seats is null or jsonb_typeof(p_seats) <> 'array' then
    raise exception 'صيغة التوزيع غير صحيحة';
  end if;

  v_len := jsonb_array_length(p_seats);
  if v_len > 5000 then
    raise exception 'عدد صفوف التوزيع أكبر من الحد المسموح';
  end if;

  -- قفل الفترة حتى لا تتداخل عمليتا توزيع في الوقت نفسه.
  select t.id into v_term
    from public.exam_terms t
   where t.id = p_term_id and t.school_id = v_school
   for update;
  if v_term is null then
    raise exception 'فترة الاختبارات غير موجودة في مدرستك';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_seats) as r(room_id uuid, student_id uuid, seat_no int)
     where r.room_id is null or r.student_id is null or r.seat_no is null
        or r.seat_no < 1 or r.seat_no > 999999
  ) then
    raise exception 'صف توزيع غير مكتمل أو رقم جلوس غير صالح';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_seats) as r(student_id uuid)
     group by r.student_id having count(*) > 1
  ) then
    raise exception 'طالب مكرر في التوزيع';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_seats) as r(seat_no int)
     group by r.seat_no having count(*) > 1
  ) then
    raise exception 'رقم جلوس مكرر في التوزيع';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_seats) as r(room_id uuid)
      left join public.exam_rooms rm
        on rm.id = r.room_id and rm.term_id = p_term_id and rm.school_id = v_school
     where rm.id is null
  ) then
    raise exception 'لجنة غير موجودة في هذه الفترة';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_seats) as r(student_id uuid)
      left join public.students s
        on s.id = r.student_id and s.school_id = v_school
     where s.id is null
  ) then
    raise exception 'طالب غير موجود في مدرستك';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_seats) as r(room_id uuid)
      join public.exam_rooms rm on rm.id = r.room_id and rm.school_id = v_school
     group by rm.id, rm.capacity
    having count(*) > rm.capacity
  ) then
    raise exception 'عدد الطلاب في لجنة أكبر من سعتها';
  end if;

  delete from public.exam_seats
   where term_id = p_term_id and school_id = v_school;

  insert into public.exam_seats (school_id, term_id, room_id, student_id, seat_no)
  select v_school, p_term_id, r.room_id, r.student_id, r.seat_no
    from jsonb_to_recordset(p_seats) as r(room_id uuid, student_id uuid, seat_no int);

  get diagnostics v_n = row_count;
  if v_n <> v_len then
    raise exception 'تعذر حفظ كل أرقام الجلوس';
  end if;
  return v_n;
end $$;
revoke all on function public.replace_exam_seats(uuid, jsonb) from public, anon;
grant execute on function public.replace_exam_seats(uuid, jsonb) to authenticated;

revoke all on public.exam_terms, public.exam_sessions, public.exam_rooms, public.exam_seats, public.exam_invigilators, public.exam_absences from anon;
grant select, insert, update, delete on public.exam_terms, public.exam_sessions, public.exam_rooms, public.exam_seats, public.exam_invigilators, public.exam_absences to authenticated;

notify pgrst, 'reload schema';
