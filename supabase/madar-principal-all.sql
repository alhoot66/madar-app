-- ===== migrations/011_timetable.sql (مضاف: آمن للتكرار، يُنشئ جدول الحصص إن لم يوجد) =====
-- جدول حصص المعلم: يوم + رقم الحصة -> الفصل.
-- نفّذ هذا الملف بعد 010_attendance_reason.sql.
--
--   - كل معلم يكتب جدوله هو فقط، وفي الفصول التي يصل إليها فقط.
--   - المدير والوكيل يقرؤون كل الجداول، ولا يعدّلونها.
--   - weekday: 0 = الأحد ... 4 = الخميس. period: 1 إلى 9.

create table if not exists public.timetable (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null,
  class_id uuid not null,
  weekday smallint not null check (weekday between 0 and 4),
  period smallint not null check (period between 1 and 9),
  unique (teacher_id, weekday, period),
  foreign key (teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade,
  foreign key (class_id, school_id) references public.classes(id, school_id) on delete cascade
);
create index if not exists timetable_teacher_idx on public.timetable (teacher_id);
alter table public.timetable enable row level security;

drop policy if exists timetable_read on public.timetable;
create policy timetable_read on public.timetable for select to authenticated
  using (school_id = (select public.my_school_id())
         and (teacher_id = (select auth.uid()) or (select public.is_school_manager())));
drop policy if exists timetable_insert on public.timetable;
create policy timetable_insert on public.timetable for insert to authenticated
  with check (school_id = (select public.my_school_id())
              and teacher_id = (select auth.uid())
              and public.can_access_class(class_id));
drop policy if exists timetable_update on public.timetable;
create policy timetable_update on public.timetable for update to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()))
  with check (school_id = (select public.my_school_id())
              and teacher_id = (select auth.uid())
              and public.can_access_class(class_id));
drop policy if exists timetable_delete on public.timetable;
create policy timetable_delete on public.timetable for delete to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));

-- ===== migrations/020_principal_followup.sql =====
-- «متابعة الطلاب والسلوك والمواظبة» في لوحة المدير.
-- نفّذ هذا الملف في Supabase ← SQL Editor. آمن للتكرار: يمكن تنفيذه أكثر من مرة.
--
-- بعد هذا الملف:
--   - المدير والوكيل يقرؤون غياب وسلوك كل طلاب مدرستهم فقط.
--   - المعلم يقرأ طلاب فصوله المسندة إليه فقط (كما في 007).
--   - الوكيل يقرأ أسماء حسابات مدرسته (لعرض اسم من سجّل الملاحظة).
-- لا يغيّر صلاحيات الكتابة.

-- 1) هل يستطيع المستخدم الحالي الوصول إلى هذا الطالب؟ (نفس تعريف 007)
create or replace function public.can_access_student(p_student_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.students s
     where s.id = p_student_id
       and s.school_id = public.my_school_id()
       and public.can_access_class(s.class_id)
  )
$$;
revoke all on function public.can_access_student(uuid) from public;
grant execute on function public.can_access_student(uuid) to authenticated;

-- 2) قراءة الغياب والسلوك (تُعاد كما هي إن كانت موجودة)
alter table public.attendance enable row level security;
alter table public.behavior enable row level security;
create index if not exists attendance_school_day_idx on public.attendance (school_id, day);
create index if not exists behavior_school_created_idx on public.behavior (school_id, created_at desc);

drop policy if exists attendance_read on public.attendance;
create policy attendance_read on public.attendance for select to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id));

drop policy if exists behavior_read on public.behavior;
create policy behavior_read on public.behavior for select to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id));

-- 3) المدير والوكيل يقرؤون حسابات مدرستهم (قراءة فقط)
drop policy if exists profiles_manager_read on public.profiles;
create policy profiles_manager_read on public.profiles for select to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));

-- ===== migrations/021_approval_requests.sql =====
-- «الاعتمادات والتوقيعات»: طلبات الاعتماد من المعلمين، ويعتمدها المدير أو الوكيل.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 020. آمن للتكرار.
--
-- الجدول approval_requests موجود في قاعدتك ولم يكن تعريفه في المستودع،
-- لذلك لا نعيد إنشاءه: نضيف فقط الأعمدة الناقصة (add column if not exists).
-- إن ظهر خطأ عند إرسال طلب، أرسل ناتج هذا الاستعلام:
--   select column_name, data_type, is_nullable, column_default
--     from information_schema.columns where table_schema='public' and table_name='approval_requests';
--
-- بعد هذا الملف:
--   - المعلم يرسل طلبًا باسمه في مدرسته، ويرى طلباته فقط، ويحذف طلبه ما دام معلقًا.
--   - المدير والوكيل يرون كل طلبات مدرستهم، ويعتمدون أو يرفضون بملاحظة عبر decide_approval_request.
--   - لا يستطيع أحد اعتماد طلبه هو (مثلًا الوكيل لا يعتمد استئذانه بنفسه).
--   - كل قرار يُسجَّل أيضًا في جدول approvals (من وقّع، ومتى، وبأي حالة).
--   - لا أحد يرى طلبات مدرسة أخرى.

create table if not exists public.approval_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id)
);
alter table public.approval_requests add column if not exists requested_by uuid;
alter table public.approval_requests add column if not exists request_type text;
alter table public.approval_requests add column if not exists title text;
alter table public.approval_requests add column if not exists details text;
alter table public.approval_requests add column if not exists status text default 'pending';
alter table public.approval_requests add column if not exists decided_by uuid;
alter table public.approval_requests add column if not exists decided_at timestamptz;
alter table public.approval_requests add column if not exists decision_note text;
alter table public.approval_requests add column if not exists created_at timestamptz default now();
alter table public.approval_requests alter column requested_by set default auth.uid();
alter table public.approval_requests alter column status set default 'pending';

alter table public.approval_requests drop constraint if exists approval_requests_status_chk;
alter table public.approval_requests add constraint approval_requests_status_chk
  check (status in ('pending', 'approved', 'rejected')) not valid;
alter table public.approval_requests drop constraint if exists approval_requests_text_len_chk;
alter table public.approval_requests add constraint approval_requests_text_len_chk
  check (char_length(coalesce(title, '')) <= 200 and char_length(coalesce(details, '')) <= 2000 and char_length(coalesce(decision_note, '')) <= 1000) not valid;
create index if not exists approval_requests_school_status_idx on public.approval_requests (school_id, status, created_at desc);

alter table public.approval_requests enable row level security;

drop policy if exists approval_requests_read on public.approval_requests;
create policy approval_requests_read on public.approval_requests for select to authenticated
  using (school_id = (select public.my_school_id())
         and ((select public.is_school_manager()) or requested_by = (select auth.uid())));

drop policy if exists approval_requests_insert on public.approval_requests;
create policy approval_requests_insert on public.approval_requests for insert to authenticated
  with check (school_id = (select public.my_school_id())
              and requested_by = (select auth.uid())
              and status = 'pending' and decided_by is null and decided_at is null);

drop policy if exists approval_requests_delete_own_pending on public.approval_requests;
create policy approval_requests_delete_own_pending on public.approval_requests for delete to authenticated
  using (school_id = (select public.my_school_id()) and requested_by = (select auth.uid()) and status = 'pending');
-- لا سياسة update: القرار يمر فقط عبر الدالة أدناه.

-- سجل التوقيعات: المدير والوكيل يقرؤونه لمدرستهم.
alter table public.approvals enable row level security;
drop policy if exists approvals_manager_read on public.approvals;
create policy approvals_manager_read on public.approvals for select to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));

-- القرار: اعتماد أو رفض طلب معلق، مع ملاحظة.
create or replace function public.decide_approval_request(p_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_status text := case when p_approve then 'approved' else 'rejected' end;
begin
  if v_school is null or not public.is_school_manager() then
    raise exception 'هذه العملية للمدير أو الوكيل فقط';
  end if;
  update public.approval_requests
     set status = v_status, decided_by = auth.uid(), decided_at = now(),
         decision_note = nullif(left(btrim(coalesce(p_note, '')), 1000), '')
   where id = p_id and school_id = v_school and status = 'pending'
     and requested_by is distinct from auth.uid();  -- لا يعتمد أحد طلبه بنفسه
  if not found then raise exception 'الطلب غير موجود، أو تم البت فيه، أو أنه طلبك أنت (يعتمده غيرك)'; end if;
  insert into public.approvals (school_id, document_type, document_id, signer_id, status, signed_at)
  values (v_school, 'approval_request', p_id, auth.uid(), v_status, now());
end $$;
revoke all on function public.decide_approval_request(uuid, boolean, text) from public;
grant execute on function public.decide_approval_request(uuid, boolean, text) to authenticated;

-- ===== migrations/022_admin_followup.sql =====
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

-- ===== migrations/023_teacher_attendance_behavior.sql =====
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


-- ===== migrations/024_school_timetable.sql =====
-- إنشاء جدول حصص المدرسة تلقائيًا من قسم الإدارة.
-- نفّذ هذا الملف بعد 011_timetable.sql و 023. آمن للتكرار: يمكن تنفيذه أكثر من مرة.
--
-- بعد هذا الملف:
--   - لكل إسناد (معلم + فصل + مادة) عدد حصص أسبوعي يحدده المدير.
--   - كل حصة في الجدول تحفظ المادة أيضًا، لا الفصل فقط.
--   - المدير والوكيل يكتبون جدول المدرسة كاملًا ويعتمدونه دفعة واحدة،
--     فيظهر لكل معلم في «جدول حصصي» وشاشة «اليوم».
--   - المعلم ما زال يعدّل جدوله هو كما في 011.
--   - المدير يحجز حصصًا لمعلم (لا يُوضع فيها شيء)، مثل: الثلاثاء الأولى والثانية فقط.

-- 1) عدد الحصص الأسبوعية لكل إسناد
alter table public.teacher_assignments
  add column if not exists weekly_periods smallint not null default 0;
alter table public.teacher_assignments drop constraint if exists teacher_assignments_weekly_periods_check;
alter table public.teacher_assignments add constraint teacher_assignments_weekly_periods_check
  check (weekly_periods between 0 and 20);

drop policy if exists assignments_manager_update on public.teacher_assignments;
create policy assignments_manager_update on public.teacher_assignments for update to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()))
  with check (school_id = (select public.my_school_id()));

-- 2) المادة في الجدول (تُمسح من الحصة إن حُذفت المادة)
alter table public.timetable
  add column if not exists subject_id uuid references public.subjects(id) on delete set null;
create index if not exists timetable_school_class_idx on public.timetable (school_id, class_id, weekday, period);

-- 3) المدير والوكيل يكتبون جداول مدرستهم
drop policy if exists timetable_manager_insert on public.timetable;
create policy timetable_manager_insert on public.timetable for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
drop policy if exists timetable_manager_update on public.timetable;
create policy timetable_manager_update on public.timetable for update to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()))
  with check (school_id = (select public.my_school_id()));
drop policy if exists timetable_manager_delete on public.timetable;
create policy timetable_manager_delete on public.timetable for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));

-- 4) اعتماد جدول المدرسة كاملًا في خطوة واحدة: يمسح القديم ويكتب الجديد، أو لا يغيّر شيئًا.
--    p_rows: [{"teacher_id": "...", "class_id": "...", "subject_id": "...", "weekday": 0, "period": 1}, ...]
create or replace function public.save_school_timetable(p_rows jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_count integer;
begin
  if not public.is_school_manager() then
    raise exception 'اعتماد جدول المدرسة للمدير والوكيل فقط';
  end if;
  if jsonb_typeof(p_rows) <> 'array' then
    raise exception 'صيغة الجدول غير صحيحة';
  end if;

  if exists (select 1 from jsonb_to_recordset(p_rows) as r(class_id uuid, weekday smallint, period smallint)
              group by class_id, weekday, period having count(*) > 1) then
    raise exception 'في الجدول فصل عنده حصتان في الوقت نفسه';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_rows) as r(teacher_id uuid, weekday smallint, period smallint)
              group by teacher_id, weekday, period having count(*) > 1) then
    raise exception 'في الجدول معلم عنده حصتان في الوقت نفسه';
  end if;

  delete from public.timetable where school_id = v_school;
  insert into public.timetable (school_id, teacher_id, class_id, subject_id, weekday, period)
    select v_school, r.teacher_id, r.class_id, r.subject_id, r.weekday, r.period
      from jsonb_to_recordset(p_rows) as r(teacher_id uuid, class_id uuid, subject_id uuid, weekday smallint, period smallint);
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.save_school_timetable(jsonb) from public;
grant execute on function public.save_school_timetable(jsonb) to authenticated;

-- 5) حصص محجوزة للمعلم: لا يضع فيها الإنشاء التلقائي ولا النقل اليدوي حصصًا.
--    مثال: الأستاذ خالد يدرّس يوم الثلاثاء الحصتين الأولى والثانية فقط، فتُحجز بقية حصصه ذلك اليوم.
create table if not exists public.teacher_blocked_periods (
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null,
  weekday smallint not null check (weekday between 0 and 4),
  period smallint not null check (period between 1 and 9),
  primary key (teacher_id, weekday, period),
  foreign key (teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade
);
alter table public.teacher_blocked_periods enable row level security;
drop policy if exists teacher_blocked_read on public.teacher_blocked_periods;
create policy teacher_blocked_read on public.teacher_blocked_periods for select to authenticated
  using (school_id = (select public.my_school_id())
         and ((select public.is_school_manager()) or teacher_id = (select auth.uid())));
drop policy if exists teacher_blocked_manager_insert on public.teacher_blocked_periods;
create policy teacher_blocked_manager_insert on public.teacher_blocked_periods for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
drop policy if exists teacher_blocked_manager_delete on public.teacher_blocked_periods;
create policy teacher_blocked_manager_delete on public.teacher_blocked_periods for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));

-- ===== migrations/025_cover_lessons.sql =====
-- حصص الانتظار: غياب المعلمين اليومي، وإسناد حصص الغائب إلى معلم متفرغ.
-- نفّذ هذا الملف بعد 024_school_timetable.sql. آمن للتكرار: يمكن تنفيذه أكثر من مرة.
--
-- بعد هذا الملف:
--   - المدير والوكيل يسجلون غياب المعلمين لكل يوم، ويسندون حصص الغائب (الانتظار).
--   - المعلم يرى حصص الانتظار المسندة إليه فقط، في شاشة «اليوم».
--   - لا يُسند معلم إلى حصتي انتظار في الوقت نفسه، ولا تُسند حصة الفصل مرتين.

-- 1) غياب المعلمين
create table if not exists public.teacher_absences (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null,
  day date not null,
  reason text check (reason is null or char_length(reason) <= 200),
  recorded_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (teacher_id, day),
  foreign key (teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade
);
create index if not exists teacher_absences_school_day_idx on public.teacher_absences (school_id, day);
alter table public.teacher_absences enable row level security;

drop policy if exists teacher_absences_read on public.teacher_absences;
create policy teacher_absences_read on public.teacher_absences for select to authenticated
  using (school_id = (select public.my_school_id())
         and ((select public.is_school_manager()) or teacher_id = (select auth.uid())));
drop policy if exists teacher_absences_manager_insert on public.teacher_absences;
create policy teacher_absences_manager_insert on public.teacher_absences for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
drop policy if exists teacher_absences_manager_update on public.teacher_absences;
create policy teacher_absences_manager_update on public.teacher_absences for update to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()))
  with check (school_id = (select public.my_school_id()));
drop policy if exists teacher_absences_manager_delete on public.teacher_absences;
create policy teacher_absences_manager_delete on public.teacher_absences for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));

-- 2) حصص الانتظار
create table if not exists public.cover_lessons (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  day date not null,
  period smallint not null check (period between 1 and 9),
  class_id uuid not null,
  absent_teacher_id uuid not null,
  cover_teacher_id uuid not null,
  subject_id uuid references public.subjects(id) on delete set null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (class_id, day, period),
  unique (cover_teacher_id, day, period),
  foreign key (class_id, school_id) references public.classes(id, school_id) on delete cascade,
  foreign key (absent_teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade,
  foreign key (cover_teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade
);
create index if not exists cover_lessons_school_day_idx on public.cover_lessons (school_id, day);
create index if not exists cover_lessons_cover_idx on public.cover_lessons (cover_teacher_id, day);
alter table public.cover_lessons enable row level security;

drop policy if exists cover_lessons_read on public.cover_lessons;
create policy cover_lessons_read on public.cover_lessons for select to authenticated
  using (school_id = (select public.my_school_id())
         and ((select public.is_school_manager()) or cover_teacher_id = (select auth.uid())));
drop policy if exists cover_lessons_manager_insert on public.cover_lessons;
create policy cover_lessons_manager_insert on public.cover_lessons for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
drop policy if exists cover_lessons_manager_delete on public.cover_lessons;
create policy cover_lessons_manager_delete on public.cover_lessons for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));

-- 3) حصص الانتظار للمعلم في يوم، مع اسم الفصل والمادة والمعلم الغائب
--    (المعلم لا يقرأ الفصول غير المسندة إليه، فنعطيه الأسماء فقط من هنا).
create or replace function public.my_cover_lessons(p_day date)
returns table (period smallint, class_name text, subject_name text, absent_name text)
language sql stable security definer set search_path = '' as $$
  select cl.period, c.name::text, s.name::text, p.full_name::text
    from public.cover_lessons cl
    join public.classes c on c.id = cl.class_id
    left join public.subjects s on s.id = cl.subject_id
    left join public.profiles p on p.user_id = cl.absent_teacher_id
   where cl.cover_teacher_id = (select auth.uid())
     and cl.school_id = public.my_school_id()
     and cl.day = p_day
   order by cl.period
$$;
revoke all on function public.my_cover_lessons(date) from public;
grant execute on function public.my_cover_lessons(date) to authenticated;

-- ===== migrations/026_school_bell.sql =====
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

-- ===== migrations/027_attendance_realtime.sql =====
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

-- ===== migrations/028_teacher_followup.sql =====
-- «المتابعة الإدارية للمعلمين»: حضور المعلمين وتأخرهم وخروجهم المبكر والمناوبة والملاحظات.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 025_cover_lessons.sql. آمن للتكرار.
--
-- بعد هذا الملف:
--   - المدير والوكيل يسجلون لكل معلم: عدم الحضور، التأخر عن الدوام أو الحصة، الخروج المبكر،
--     عدم حضور المناوبة أو التأخر عنها، عدم المشاركة، ملاحظة إيجابية، أو أخرى.
--   - المعلم يقرأ ما سُجّل عليه فقط، ولا يعدّل شيئًا.
--   - تسجيل المعلم غائبًا من «لوحة اليوم» يضيفه أيضًا إلى غياب المعلمين (025)، فتظهر حصصه في «حصص الانتظار».

create table if not exists public.teacher_notes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null,
  day date not null,
  at_time text check (at_time is null or at_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  kind text not null check (kind in ('absent','late_start','late_class','early_leave','duty_absent','duty_late','no_participation','positive','other')),
  details text check (details is null or char_length(details) <= 500),
  recorded_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade
);
create index if not exists teacher_notes_school_day_idx on public.teacher_notes (school_id, day);
create index if not exists teacher_notes_teacher_idx on public.teacher_notes (teacher_id, day);
alter table public.teacher_notes enable row level security;

drop policy if exists teacher_notes_read on public.teacher_notes;
create policy teacher_notes_read on public.teacher_notes for select to authenticated
  using (school_id = (select public.my_school_id())
         and ((select public.is_school_manager()) or teacher_id = (select auth.uid())));
drop policy if exists teacher_notes_manager_insert on public.teacher_notes;
create policy teacher_notes_manager_insert on public.teacher_notes for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_manager()));
drop policy if exists teacher_notes_manager_update on public.teacher_notes;
create policy teacher_notes_manager_update on public.teacher_notes for update to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()))
  with check (school_id = (select public.my_school_id()));
drop policy if exists teacher_notes_manager_delete on public.teacher_notes;
create policy teacher_notes_manager_delete on public.teacher_notes for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));

-- ===== migrations/029_student_violations.sql =====
-- «السلوك والمواظبة»: مخالفات الطلاب حسب لائحة السلوك (الدرجات 1–5)، كما في نسخة مدار السابقة.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 020_principal_followup.sql. آمن للتكرار.
--
-- بعد هذا الملف:
--   - المدير والوكيل يسجلون مخالفات أي طالب في مدرستهم، ويعدّلون حالة إشعار ولي الأمر، ويحذفون.
--   - المعلم يسجّل مخالفة لطلاب فصوله المسندة إليه فقط، ويقرأ مخالفاتهم.
--   - يُحفظ مع كل مخالفة: رقم التكرار والحسم والإجراء الواجب وقت التسجيل.

create table if not exists public.student_violations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  degree smallint not null check (degree between 1 and 5),
  violation text not null check (char_length(violation) <= 300),
  day date not null,
  occurrence smallint not null default 1 check (occurrence >= 1),
  deduction smallint not null default 0 check (deduction >= 0),
  procedure text check (procedure is null or char_length(procedure) <= 1000),
  notes text check (notes is null or char_length(notes) <= 500),
  notified boolean not null default false,
  recorded_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists student_violations_school_day_idx on public.student_violations (school_id, day desc);
create index if not exists student_violations_student_idx on public.student_violations (student_id);
alter table public.student_violations enable row level security;

drop policy if exists student_violations_read on public.student_violations;
create policy student_violations_read on public.student_violations for select to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
drop policy if exists student_violations_insert on public.student_violations;
create policy student_violations_insert on public.student_violations for insert to authenticated
  with check (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
drop policy if exists student_violations_manager_update on public.student_violations;
create policy student_violations_manager_update on public.student_violations for update to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()))
  with check (school_id = (select public.my_school_id()));
drop policy if exists student_violations_manager_delete on public.student_violations;
create policy student_violations_manager_delete on public.student_violations for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));

-- ===== 030_school_header.sql =====
-- 030: ترويسة الصفحة الرئيسية: «إدارة التعليم بـ...»، وتبديل نوع المدرسة (بنين/بنات) بضغطة من الرئيسية.
alter table public.schools add column if not exists edu_office text check (char_length(edu_office) <= 120);

create or replace function public.set_school_header(p_edu_office text, p_school_type text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  if p_school_type is not null and p_school_type not in ('boys', 'girls') then raise exception 'نوع المدرسة غير صحيح'; end if;
  update public.schools
     set edu_office = coalesce(nullif(trim(p_edu_office), ''), edu_office),
         school_type = coalesce(p_school_type, school_type)
   where id = public.my_school_id();
end $$;
revoke all on function public.set_school_header(text, text) from public;
grant execute on function public.set_school_header(text, text) to authenticated;

-- ===== 031_period_attendance.sql =====
-- 031: غياب الطلاب بالحصة (الحصة الأولى، الثانية، ...) بدل اليوم فقط.
-- جدول attendance اليومي يبقى كما هو للتقارير: يُحدَّث من أول حصة مرصودة في اليوم.
create table if not exists public.period_attendance (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  day date not null,
  period smallint not null check (period between 1 and 10),
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  recorded_by uuid default auth.uid(),
  recorded_at timestamptz not null default now(),
  unique (student_id, day, period)
);
create index if not exists period_attendance_school_day_idx on public.period_attendance (school_id, day);
alter table public.period_attendance enable row level security;

drop policy if exists period_attendance_read on public.period_attendance;
drop policy if exists period_attendance_insert on public.period_attendance;
drop policy if exists period_attendance_update on public.period_attendance;
drop policy if exists period_attendance_delete on public.period_attendance;
create policy period_attendance_read on public.period_attendance for select to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
create policy period_attendance_insert on public.period_attendance for insert to authenticated
  with check (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
create policy period_attendance_update on public.period_attendance for update to authenticated
  using (school_id = (select public.my_school_id()) and public.can_access_student(student_id))
  with check (school_id = (select public.my_school_id()) and public.can_access_student(student_id));
create policy period_attendance_delete on public.period_attendance for delete to authenticated
  using (school_id = (select public.my_school_id()) and public.is_school_manager());

-- ===== 032_teachers_see_all_classes.sql =====
-- 032: قرار المستخدم (2026-12-20): كل معلم يرى كل فصول مدرسته وطلابها فور إضافتهم، بلا خطوة إسناد.
-- «توزيع الفصول والمواد» يبقى للجدول فقط. ولا يرى أحد بيانات مدرسة أخرى.
create or replace function public.can_access_class(p_class_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classes c
     where c.id = p_class_id
       and c.school_id = public.my_school_id()
  )
$$;
revoke all on function public.can_access_class(uuid) from public;
grant execute on function public.can_access_class(uuid) to authenticated;

-- ===== migrations/034_remove_member.sql =====
-- حذف معلم أو وكيل من المدرسة نهائيًا (للمدير).
-- نفّذ هذا الملف بعد 033 (وهو ضمن madar-principal-all.sql).
-- سجلات المدرسة التي كتبها (سلوك، درجات، اعتمادات) تبقى وتُنسب للمدير، مثل حذف المعلم لحسابه بنفسه.
-- جدول حصصه وإسناده وانتظاره ومتابعته تُحذف معه.

create or replace function public.remove_member(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := (select auth.uid());
  v_school uuid := public.my_school_id();
  v_p public.profiles%rowtype;
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  if p_user_id = v_admin then raise exception 'لا يمكن حذف حسابك من هنا'; end if;
  select * into v_p from public.profiles where user_id = p_user_id and school_id = v_school;
  if not found then raise exception 'الحساب غير موجود في مدرستك'; end if;
  if v_p.role = 'admin' then raise exception 'لا يمكن حذف مدير'; end if;

  update public.behavior set recorded_by = v_admin where school_id = v_school and recorded_by = p_user_id;
  update public.grades set teacher_id = v_admin where school_id = v_school and teacher_id = p_user_id;
  update public.approvals set signer_id = v_admin where school_id = v_school and signer_id = p_user_id;
  delete from public.teacher_assignments where school_id = v_school and teacher_id = p_user_id;
  delete from public.teacher_invites where used_by = p_user_id;
  delete from public.profiles where user_id = p_user_id;
  delete from auth.users where id = p_user_id;
end $$;
revoke all on function public.remove_member(uuid) from public;
grant execute on function public.remove_member(uuid) to authenticated;

-- ===== migrations/035_delete_class.sql =====
-- حذف فصل كامل (للمدير والوكيل)، مع طلابه إن طُلب ذلك.
-- نفّذ هذا الملف بعد 034 (وهو ضمن madar-principal-all.sql).
-- يحذف كل ما يرتبط بالفصل أو بطلابه في أي جدول (حضور، سلوك، درجات، إسناد، جدول حصص...)
-- بالبحث في قيود الربط نفسها، فلا يمنع الحذف جدول جديد يُضاف لاحقًا.

create or replace function public.delete_class(p_class_id uuid, p_with_students boolean default false) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_ids uuid[];
  r record;
begin
  if not public.is_school_manager() then raise exception 'هذه العملية للإدارة فقط'; end if;
  if not exists (select 1 from public.classes where id = p_class_id and school_id = v_school) then
    raise exception 'الفصل غير موجود في مدرستك';
  end if;
  select coalesce(array_agg(id), '{}') into v_ids from public.students where class_id = p_class_id and school_id = v_school;
  if array_length(v_ids, 1) > 0 and not p_with_students then
    raise exception 'في الفصل % طالب. اختر حذفهم مع الفصل.', array_length(v_ids, 1);
  end if;

  -- كل جدول يرتبط بالطلاب: نحذف صفوف طلاب هذا الفصل (العمود الأول في قيد الربط هو رقم الطالب)
  for r in
    select c.conrelid::regclass as tbl, a.attname as col
      from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid = 'public.students'::regclass and c.conrelid <> 'public.students'::regclass
  loop
    execute format('delete from %s where %I = any($1)', r.tbl, r.col) using v_ids;
  end loop;
  delete from public.students where id = any(v_ids);

  -- كل جدول يرتبط بالفصل (إسناد، جدول حصص، انتظار...)
  for r in
    select c.conrelid::regclass as tbl, a.attname as col
      from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid = 'public.classes'::regclass and c.conrelid <> 'public.classes'::regclass
  loop
    execute format('delete from %s where %I = $1', r.tbl, r.col) using p_class_id;
  end loop;
  delete from public.classes where id = p_class_id;
  return coalesce(array_length(v_ids, 1), 0);
end $$;
revoke all on function public.delete_class(uuid, boolean) from public;
grant execute on function public.delete_class(uuid, boolean) to authenticated;

-- ===== 046_classes_read_fix.sql =====
-- قراءة الفصول: الشرط مباشر على مدرسة المستخدم، بلا إعادة قراءة جدول classes داخل السياسة.
drop policy if exists classes_read on public.classes;
create policy classes_read on public.classes for select to authenticated
  using (school_id = (select public.my_school_id()));

-- ===== 047_teacher_own_classes.sql =====
-- 047: المعلم يرى فصوله هو فقط (إسناد المواد أو حصصه في الجدول المعتمد).
-- نفّذ هذا الملف بعد 046. آمن للتكرار، ولا يحذف أي بيانات.
--
-- المدير والوكيل والمرشد يبقون يرون كل فصول المدرسة وطلابها.
-- استيراد الطلاب وإنشاء فصل يتمان بحساب الإدارة، وسياسة القراءة تسمح للإدارة
-- بقراءة الفصل الجديد دون إعادة قراءة جدول classes، فيبقى الاستيراد يعمل.
-- المعلم لا يقرأ فصلًا إلا إذا أُسند إليه أو ظهرت له حصة فيه في الجدول.

create or replace function public.can_access_class(p_class_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classes c
     where c.id = p_class_id
       and c.school_id = public.my_school_id()
       and (
         public.is_school_manager()
         or exists (
           select 1 from public.teacher_assignments a
            where a.class_id = c.id and a.teacher_id = (select auth.uid())
         )
         or exists (
           select 1 from public.timetable t
            where t.class_id = c.id and t.teacher_id = (select auth.uid())
         )
       )
  )
$$;
revoke all on function public.can_access_class(uuid) from public;
grant execute on function public.can_access_class(uuid) to authenticated;

drop policy if exists classes_read on public.classes;
create policy classes_read on public.classes for select to authenticated
  using (
    school_id = (select public.my_school_id())
    and (
      (select public.is_school_manager())
      or exists (
        select 1 from public.teacher_assignments a
         where a.class_id = classes.id and a.teacher_id = (select auth.uid())
      )
      or exists (
        select 1 from public.timetable t
         where t.class_id = classes.id and t.teacher_id = (select auth.uid())
      )
    )
  );

-- ===== 048_timetable_realtime.sql =====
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

-- ===== 049_timetable_teacher_readonly.sql =====
-- 049: تعديل جدول الحصص واعتماده للمدير فقط.
-- نفّذ هذا الملف بعد 048. آمن للتكرار، ولا يحذف أي بيانات.
--
-- المعلم والوكيل والمرشد يقرؤون الجدول كما كان، ولا يكتبون فيه.
-- سياسات كتابة المعلم من 011 تُحذف.
-- سياسات الكتابة من 024 كانت تسمح للمدير والوكيل والمرشد عبر is_school_manager()،
-- فتصير للمدير (role = admin) فقط.
-- عدد الحصص الأسبوعية والحصص المحجوزة تحرّك الجدول، فتعديلها للمدير فقط.
-- صلاحيات الوكيل خارج الجدول لا تتغير. حصص الانتظار (025) تقرأ الجدول ولا تكتب فيه.

create or replace function public.is_school_principal() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
     where user_id = (select auth.uid()) and active and role = 'admin'
  )
$$;
revoke all on function public.is_school_principal() from public;
grant execute on function public.is_school_principal() to authenticated;

drop policy if exists timetable_insert on public.timetable;
drop policy if exists timetable_update on public.timetable;
drop policy if exists timetable_delete on public.timetable;

drop policy if exists timetable_manager_insert on public.timetable;
create policy timetable_manager_insert on public.timetable for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_principal()));
drop policy if exists timetable_manager_update on public.timetable;
create policy timetable_manager_update on public.timetable for update to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_principal()))
  with check (school_id = (select public.my_school_id()));
drop policy if exists timetable_manager_delete on public.timetable;
create policy timetable_manager_delete on public.timetable for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_principal()));

drop policy if exists teacher_blocked_manager_insert on public.teacher_blocked_periods;
create policy teacher_blocked_manager_insert on public.teacher_blocked_periods for insert to authenticated
  with check (school_id = (select public.my_school_id()) and (select public.is_school_principal()));
drop policy if exists teacher_blocked_manager_delete on public.teacher_blocked_periods;
create policy teacher_blocked_manager_delete on public.teacher_blocked_periods for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_principal()));

-- الوكيل يبقى يعدّل الإسناد نفسه. تغيير عدد الحصص الأسبوعية للمدير فقط.
create or replace function public.guard_weekly_periods() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.weekly_periods is distinct from old.weekly_periods and not public.is_school_principal() then
    raise exception 'تعديل عدد الحصص الأسبوعية لمدير المدرسة فقط';
  end if;
  return new;
end $$;
drop trigger if exists guard_weekly_periods on public.teacher_assignments;
create trigger guard_weekly_periods
  before update on public.teacher_assignments
  for each row execute function public.guard_weekly_periods();

create or replace function public.save_school_timetable(p_rows jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_count integer;
begin
  if not public.is_school_principal() then
    raise exception 'اعتماد جدول المدرسة لمدير المدرسة فقط';
  end if;
  if jsonb_typeof(p_rows) <> 'array' then
    raise exception 'صيغة الجدول غير صحيحة';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_rows) as r(class_id uuid, weekday smallint, period smallint)
              group by class_id, weekday, period having count(*) > 1) then
    raise exception 'في الجدول فصل عنده حصتان في الوقت نفسه';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_rows) as r(teacher_id uuid, weekday smallint, period smallint)
              group by teacher_id, weekday, period having count(*) > 1) then
    raise exception 'في الجدول معلم عنده حصتان في الوقت نفسه';
  end if;

  delete from public.timetable where school_id = v_school;
  insert into public.timetable (school_id, teacher_id, class_id, subject_id, weekday, period)
    select v_school, r.teacher_id, r.class_id, r.subject_id, r.weekday, r.period
      from jsonb_to_recordset(p_rows) as r(teacher_id uuid, class_id uuid, subject_id uuid, weekday smallint, period smallint);
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.save_school_timetable(jsonb) from public;
grant execute on function public.save_school_timetable(jsonb) to authenticated;

-- مرحلة الوكيل والمرشد الطلابي: وكيل ابتدائي، مرشد متوسط، وهكذا. آمن للتكرار.
-- الدور يبقى deputy أو counselor، والمرحلة في عمود مستقل.
-- الفارغ يعني كل المراحل، فلا يتغير أي حساب موجود.
alter table public.profiles add column if not exists staff_stage text;
alter table public.profiles drop constraint if exists profiles_staff_stage_check;
alter table public.profiles add constraint profiles_staff_stage_check
  check (staff_stage is null or (role in ('deputy', 'counselor') and staff_stage in ('ابتدائي', 'متوسط', 'ثانوي')));

-- تكملة 038: requester_name عمود قديم إلزامي، والمشغّل approval_requester_stamp يضع فيه NULL
-- لأن التطبيق يرسل requested_by لا requester_id، فيُرفض كل طلب. آمن للتكرار.
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'approval_requests' and column_name = 'requester_name') then
    alter table public.approval_requests alter column requester_name drop not null;
  end if;
end $$;

-- اختصاص الوكيل: وكيل شؤون الطلاب (students)، وكيل شؤون المعلمين (teachers)، وكيل الشؤون المدرسية والتعليمية (school). آمن للتكرار.
-- الدور يبقى deputy بالصلاحيات نفسها، والفارغ يعني وكيلًا عامًا، فلا يتغير أي حساب موجود.
alter table public.profiles add column if not exists staff_duty text;
alter table public.profiles drop constraint if exists profiles_staff_duty_check;
alter table public.profiles add constraint profiles_staff_duty_check
  check (staff_duty is null or (role = 'deputy' and staff_duty in ('students', 'teachers', 'school')));
notify pgrst, 'reload schema';

-- 054: الوكيل والمرشد الطلابي بالاسم فقط (بلا بريد)، ودخولهما برابط خاص بالإدارة بعد موافقة المدير.
-- نفّذه بعد 053. آمن للتكرار. لا يغيّر رابط المعلمين (043) ولا أي حساب موجود.
--
-- هذه الحسابات ترى المدرسة كلها، لذلك:
--   1) لها رابط مستقل بمفتاح مختلف، وأسماؤها لا تظهر أبدًا في رابط المعلمين ولا يمكن طلبها منه.
--   2) كل طلب يُعرض بدوره، ويوافق عليه المدير وحده وواحدًا واحدًا. «موافقة على الكل» (decide_joins) لا تشمله.
--   3) الدور يُؤخذ من السجل الذي كتبه المدير لا من الطلب، ويجب أن يطابق الدور الذي رآه المدير وقت الموافقة.
--   4) من له بريد وكلمة مرور لا يظهر في الرابط، فلا يُستبدل حسابه من هنا.

create table if not exists public.staff_links(
  school_id uuid primary key references public.schools(id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now()
);
alter table public.staff_links enable row level security;
revoke all on public.staff_links from public, anon, authenticated;

create or replace function public.madar_staff_link_eligible(p public.profiles) returns boolean
language sql immutable set search_path = '' as $$
  select p.role in ('deputy', 'counselor') and p.active and (p.no_account or p.via_link)
$$;
revoke all on function public.madar_staff_link_eligible(public.profiles) from public, anon, authenticated;

-- 1) إضافة وكلاء ومرشدين بالاسم (للمدير فقط). كل عنصر: {full_name, role, stage?, duty?}.
--    يعيد لكل اسم: added أو exists (مع دور السجل الموجود).
create or replace function public.add_staff_records(p_staff jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_out jsonb := '[]'::jsonb;
  v_name text; v_role text; v_stage text; v_duty text; v_have text;
  r jsonb;
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  if p_staff is null or jsonb_typeof(p_staff) <> 'array' then raise exception 'لا توجد أسماء'; end if;
  if jsonb_array_length(p_staff) > 200 then raise exception 'الأسماء كثيرة. أضفها على دفعات'; end if;
  for r in select value from jsonb_array_elements(p_staff) loop
    v_name := regexp_replace(trim(coalesce(r ->> 'full_name', '')), '\s+', ' ', 'g');
    v_role := r ->> 'role'; v_stage := nullif(r ->> 'stage', ''); v_duty := nullif(r ->> 'duty', '');
    if v_name = '' or length(v_name) > 120 then raise exception 'اكتب الاسم الكامل'; end if;
    if v_role is null or v_role not in ('deputy', 'counselor') then raise exception 'نوع الحساب غير صحيح: %', v_name; end if;
    select p.role into v_have from public.profiles p
     where p.school_id = v_school and public.madar_norm_name(p.full_name) = public.madar_norm_name(v_name) limit 1;
    if found then
      v_out := v_out || jsonb_build_object('full_name', v_name, 'status', 'exists', 'role', v_have);
      continue;
    end if;
    -- قيود profiles (050 و052 و053) ترفض أي مرحلة أو اختصاص غير معروف.
    insert into public.profiles(user_id, school_id, full_name, role, staff_stage, staff_duty, no_account)
    values (gen_random_uuid(), v_school, v_name, v_role, v_stage, v_duty, true);
    v_out := v_out || jsonb_build_object('full_name', v_name, 'status', 'added', 'role', v_role);
  end loop;
  return v_out;
end $$;
revoke all on function public.add_staff_records(jsonb) from public, anon;
grant execute on function public.add_staff_records(jsonb) to authenticated;

-- 2) رابط الإدارة (للمدير). p_renew = true يلغي الرابط القديم وطلبات الوكلاء والمرشدين المعلقة.
create or replace function public.staff_link(p_renew boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  if p_renew then
    delete from public.staff_links where school_id = v_school;
    delete from public.link_requests q using public.profiles p
     where q.school_id = v_school and p.user_id = q.record_id and p.role <> 'teacher';
  end if;
  insert into public.staff_links(school_id, token)
  values (v_school, replace(gen_random_uuid()::text, '-', ''))
  on conflict (school_id) do nothing;
  return jsonb_build_object(
    'token', (select token from public.staff_links where school_id = v_school),
    'names', (select count(*) from public.profiles p where p.school_id = v_school and public.madar_staff_link_eligible(p)),
    'joined', (select count(*) from public.profiles p where p.school_id = v_school and public.madar_staff_link_eligible(p) and not p.no_account));
end $$;
revoke all on function public.staff_link(boolean) from public, anon;
grant execute on function public.staff_link(boolean) to authenticated;

-- 3) ما يراه من يفتح رابط الإدارة: اسم المدرسة وأسماء الوكلاء والمرشدين، بلا أدوارهم.
create or replace function public.staff_link_info(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_school uuid;
begin
  select school_id into v_school from public.staff_links where token = p_token;
  if v_school is null then return null; end if;
  return (select jsonb_build_object(
    'school', s.name, 'school_type', s.school_type,
    'teachers', coalesce((select jsonb_agg(jsonb_build_object('id', p.user_id, 'name', p.full_name) order by p.full_name)
                            from public.profiles p where p.school_id = v_school and public.madar_staff_link_eligible(p)), '[]'::jsonb))
    from public.schools s where s.id = v_school);
end $$;
revoke all on function public.staff_link_info(text) from public;
grant execute on function public.staff_link_info(text) to anon, authenticated;

-- 4) الوكيل أو المرشد يختار اسمه. لا يُرسل دورًا، ولا يحصل على شيء قبل الموافقة.
create or replace function public.request_staff_join(p_token text, p_record uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_school uuid;
begin
  if v_uid is null then raise exception 'تعذر الدخول. افتح الرابط مرة أخرى'; end if;
  if exists (select 1 from public.profiles where user_id = v_uid) then return public.my_join_status(); end if;
  select school_id into v_school from public.staff_links where token = p_token;
  if v_school is null then raise exception 'الرابط قديم أو غير صحيح. اطلب الرابط الجديد من إدارة المدرسة'; end if;
  if not exists (select 1 from public.profiles p
                  where p.user_id = p_record and p.school_id = v_school and public.madar_staff_link_eligible(p)) then
    raise exception 'الاسم غير موجود. حدّث الصفحة واختر اسمك';
  end if;
  delete from public.link_requests where user_id = v_uid;
  if (select count(*) from public.link_requests where school_id = v_school and status = 'pending') >= 300 then
    raise exception 'الطلبات المعلقة كثيرة. تواصل مع إدارة المدرسة';
  end if;
  insert into public.link_requests(school_id, record_id, user_id, num)
  values (v_school, p_record, v_uid, 100 + floor(random() * 900)::int);
  return public.my_join_status();
end $$;
revoke all on function public.request_staff_join(text, uuid) from public, anon;
grant execute on function public.request_staff_join(text, uuid) to authenticated;

-- 5) قائمة طلبات المعلمين (043) تبقى للمعلمين فقط، حتى لا يظهر فيها وكيل بلا دوره في نسخة قديمة من البرنامج.
create or replace function public.pending_joins() returns table(id uuid, full_name text, num smallint, created_at timestamptz, replaces boolean, rivals integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  return query
    select r.id, p.full_name, r.num, r.created_at, not p.no_account,
           (count(*) over (partition by r.record_id))::int - 1
      from public.link_requests r join public.profiles p on p.user_id = r.record_id
     where r.school_id = public.my_school_id() and r.status = 'pending' and p.role = 'teacher'
     order by p.full_name, r.created_at;
end $$;
revoke all on function public.pending_joins() from public, anon;
grant execute on function public.pending_joins() to authenticated;

create or replace function public.pending_staff_joins()
returns table(id uuid, full_name text, role text, stage text, duty text, num smallint, created_at timestamptz, replaces boolean, rivals integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  return query
    select r.id, p.full_name, p.role::text, p.staff_stage, p.staff_duty, r.num, r.created_at, not p.no_account,
           (count(*) over (partition by r.record_id))::int - 1
      from public.link_requests r join public.profiles p on p.user_id = r.record_id
     where r.school_id = public.my_school_id() and r.status = 'pending' and p.role in ('deputy', 'counselor')
     order by p.full_name, r.created_at;
end $$;
revoke all on function public.pending_staff_joins() from public, anon;
grant execute on function public.pending_staff_joins() to authenticated;

-- 6) موافقة المدير على وكيل أو مرشد واحد. p_role وp_stage وp_duty هي ما رآه المدير على الشاشة؛
--    إن تغيّر السجل بعدها تُرفض العملية. الرفض يتم بالدالة الحالية decide_joins(ids, false).
create or replace function public.approve_staff_join(p_id uuid, p_role text, p_stage text default null, p_duty text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_req public.link_requests%rowtype;
  v_rec public.profiles%rowtype;
  r record;
begin
  if not public.is_school_admin() then raise exception 'هذه العملية للمدير فقط'; end if;
  select * into v_req from public.link_requests where id = p_id and school_id = v_school and status = 'pending' for update;
  if not found then return false; end if;
  select * into v_rec from public.profiles where user_id = v_req.record_id and school_id = v_school for update;
  if not found or not public.madar_staff_link_eligible(v_rec) then return false; end if;
  if v_rec.role::text is distinct from p_role or v_rec.staff_stage is distinct from nullif(p_stage, '')
     or v_rec.staff_duty is distinct from nullif(p_duty, '') then
    raise exception 'تغيّر نوع الحساب بعد فتح الصفحة. حدّثها ثم راجع الطلب';
  end if;
  if exists (select 1 from public.profiles where user_id = v_req.user_id) then return false; end if;

  delete from public.link_requests where id = v_req.id;
  update public.link_requests set status = 'rejected' where record_id = v_req.record_id;

  insert into public.profiles(user_id, school_id, full_name, role, staff_stage, staff_duty, created_at, no_account, via_link)
  values (v_req.user_id, v_school, v_rec.full_name, v_rec.role, v_rec.staff_stage, v_rec.staff_duty, v_rec.created_at, true, true);
  if not v_rec.no_account then
    -- جهاز بديل: ما سجله من دخوله القديم يُنسب إليه، ثم يتوقف القديم.
    perform set_config('madar.moving', '1', true);
    for r in select c.table_name, c.column_name from information_schema.columns c
               join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
              where c.table_schema = 'public' and c.data_type = 'uuid' and c.column_name in ('recorded_by', 'requested_by') loop
      execute format('update public.%I set %I = $1 where %I = $2', r.table_name, r.column_name, r.column_name)
        using v_req.user_id, v_req.record_id;
    end loop;
    perform set_config('madar.moving', '', true);
    update public.profiles set no_account = true where user_id = v_req.record_id;
  end if;
  perform public.madar_move_teacher(v_req.record_id, v_req.user_id, v_school);
  update public.profiles set no_account = false where user_id = v_req.user_id;
  delete from auth.users where id = v_req.record_id and is_anonymous;
  return true;
end $$;
revoke all on function public.approve_staff_join(uuid, text, text, text) from public, anon;
grant execute on function public.approve_staff_join(uuid, text, text, text) to authenticated;

notify pgrst, 'reload schema';

-- ===== migrations/042_exams.sql =====
-- 042: قسم الاختبارات: جدول الاختبارات، اللجان وأرقام الجلوس، توزيع الملاحظة، غياب الاختبارات.
-- آمن للتكرار: يمكن تنفيذه أكثر من مرة. بعد هذا الملف نفّذ 065_exam_rls_and_seats.sql
-- (إعادة التوزيع الذرّية وتثبيت الصلاحيات). الملفان ضمن madar-principal-all.sql.
--
--   - الإدارة (المدير والوكيل والمرشد) تُنشئ فترة الاختبارات وتعدّل كل شيء فيها.
--   - أعضاء المدرسة يقرؤون الجدول واللجان (جدول معلن).
--   - المعلم يقرأ تكليفه بالملاحظة فقط، ومقاعد لجانه التي يلاحظ فيها، ولا يقرأ غياب الاختبارات ولا الأعذار ولا كشف الجلوس كاملًا.
--   - المعلم لا يُكلَّف بالملاحظة في فترة اختبار مادته (تتحقق منه الواجهة عند التوزيع).

-- 1) فترة الاختبارات (مثل: اختبارات نهاية الفصل الدراسي الأول 1448هـ)
create table if not exists public.exam_terms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  start_seat int not null default 1 check (start_seat between 1 and 999999),
  invigilators_per_room smallint not null default 1 check (invigilators_per_room between 1 and 4),
  created_at timestamptz not null default now(),
  unique (id, school_id)
);
create index if not exists exam_terms_school_idx on public.exam_terms (school_id);

-- 2) جدول الاختبارات: لكل صف (مثل «الأول المتوسط») مادة في يوم وفترة
create table if not exists public.exam_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  term_id uuid not null,
  day date not null,
  slot smallint not null default 1 check (slot between 1 and 3),
  grade text not null check (char_length(grade) between 1 and 80),
  subject_id uuid references public.subjects(id) on delete set null,
  subject_name text not null check (char_length(subject_name) between 1 and 80),
  start_time text check (start_time is null or start_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  end_time text check (end_time is null or end_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  created_at timestamptz not null default now(),
  unique (term_id, day, slot, grade),
  unique (id, school_id),
  foreign key (term_id, school_id) references public.exam_terms(id, school_id) on delete cascade
);
create index if not exists exam_sessions_term_idx on public.exam_sessions (term_id, day);

-- 3) اللجان (القاعات)
create table if not exists public.exam_rooms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  term_id uuid not null,
  number smallint not null check (number between 1 and 200),
  place text check (place is null or char_length(place) <= 80),
  capacity smallint not null default 20 check (capacity between 1 and 200),
  unique (term_id, number),
  unique (id, school_id),
  foreign key (term_id, school_id) references public.exam_terms(id, school_id) on delete cascade
);

-- 4) أرقام الجلوس: لكل طالب لجنة ورقم جلوس في الفترة
create table if not exists public.exam_seats (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  term_id uuid not null,
  room_id uuid not null,
  student_id uuid not null,
  seat_no int not null,
  unique (term_id, student_id),
  unique (term_id, seat_no),
  foreign key (term_id, school_id) references public.exam_terms(id, school_id) on delete cascade,
  foreign key (room_id, school_id) references public.exam_rooms(id, school_id) on delete cascade,
  foreign key (student_id, school_id) references public.students(id, school_id) on delete cascade
);
create index if not exists exam_seats_room_idx on public.exam_seats (room_id);

-- 5) الملاحظة: معلم في لجنة في يوم وفترة، ولا يُكلَّف بلجنتين في الوقت نفسه
create table if not exists public.exam_invigilators (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  term_id uuid not null,
  day date not null,
  slot smallint not null default 1 check (slot between 1 and 3),
  room_id uuid not null,
  teacher_id uuid not null,
  unique (term_id, day, slot, teacher_id),
  foreign key (term_id, school_id) references public.exam_terms(id, school_id) on delete cascade,
  foreign key (room_id, school_id) references public.exam_rooms(id, school_id) on delete cascade,
  foreign key (teacher_id, school_id) references public.profiles(user_id, school_id) on delete cascade
);
create index if not exists exam_invigilators_teacher_idx on public.exam_invigilators (teacher_id);
create index if not exists exam_invigilators_term_idx on public.exam_invigilators (term_id, day);

-- 6) غياب الطالب عن اختبار، والاختبار البديل
create table if not exists public.exam_absences (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  session_id uuid not null,
  student_id uuid not null,
  reason text check (reason is null or char_length(reason) <= 200),
  excused boolean not null default false,
  makeup_day date,
  makeup_done boolean not null default false,
  created_at timestamptz not null default now(),
  unique (session_id, student_id),
  foreign key (session_id, school_id) references public.exam_sessions(id, school_id) on delete cascade,
  foreign key (student_id, school_id) references public.students(id, school_id) on delete cascade
);

-- الصلاحيات: الجدول واللجان لكل أعضاء المدرسة، وما يخص الطلاب للإدارة، والتعديل للإدارة فقط.
-- المعلم يرى ملاحظته ومقاعد لجانه. التفاصيل والدالة الذرّية في 065.
do $$
declare t text;
begin
  foreach t in array array['exam_terms', 'exam_sessions', 'exam_rooms', 'exam_seats', 'exam_invigilators', 'exam_absences'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_manage', t);
    execute format('create policy %I on public.%I for all to authenticated using (school_id = (select public.my_school_id()) and (select public.is_school_manager())) with check (school_id = (select public.my_school_id()) and (select public.is_school_manager()))', t || '_manage', t);
  end loop;
end $$;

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
      or exists (
        select 1 from public.exam_invigilators i
         where i.room_id = exam_seats.room_id
           and i.teacher_id = (select auth.uid())
           and i.school_id = exam_seats.school_id
      )
    )
  );

drop policy if exists exam_absences_read on public.exam_absences;
create policy exam_absences_read on public.exam_absences for select to authenticated
  using (
    school_id = (select public.my_school_id())
    and (select public.is_school_manager())
  );

-- ===== migrations/065_exam_rls_and_seats.sql =====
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

-- ===== migrations/066_meeting_tasks.sql =====
-- «قاعة الاجتماعات»: المدير أو الوكيل يكتب مهمة ويرسلها لكل المعلمين أو لمعلمين محددين.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 065. آمن للتكرار.
--   - الإدارة ترى مهام مدرستها ومن اطّلع ومن أنجز، وتحذف المهمة.
--   - المعلم يرى المهام المرسلة إليه فقط، ويسجّل اطلاعه وإنجازه ورده.

create table if not exists public.meeting_tasks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  details text check (char_length(details) <= 2000),
  due_date date,
  created_at timestamptz not null default now()
);
create table if not exists public.meeting_task_recipients (
  task_id uuid not null references public.meeting_tasks(id) on delete cascade,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  seen_at timestamptz,
  done_at timestamptz,
  reply text check (char_length(reply) <= 1000),
  primary key (task_id, teacher_id)
);
create index if not exists meeting_tasks_school_idx on public.meeting_tasks (school_id, created_at desc);
create index if not exists meeting_recipients_teacher_idx on public.meeting_task_recipients (teacher_id);

alter table public.meeting_tasks enable row level security;
alter table public.meeting_task_recipients enable row level security;

-- دالة حتى لا تستدعي سياسات الجدولين بعضها.
create or replace function public.is_meeting_recipient(p_task uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.meeting_task_recipients where task_id = p_task and teacher_id = (select auth.uid()))
$$;
create or replace function public.meeting_task_school(p_task uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select school_id from public.meeting_tasks where id = p_task
$$;

drop policy if exists meeting_tasks_read on public.meeting_tasks;
create policy meeting_tasks_read on public.meeting_tasks for select to authenticated
  using (school_id = (select public.my_school_id())
         and ((select public.is_school_manager()) or public.is_meeting_recipient(id)));
drop policy if exists meeting_tasks_delete on public.meeting_tasks;
create policy meeting_tasks_delete on public.meeting_tasks for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.is_school_manager()));

drop policy if exists meeting_recipients_read on public.meeting_task_recipients;
create policy meeting_recipients_read on public.meeting_task_recipients for select to authenticated
  using (public.meeting_task_school(task_id) = (select public.my_school_id())
         and ((select public.is_school_manager()) or teacher_id = (select auth.uid())));
-- لا سياسة insert/update: الإرسال والرد يمران عبر الدالتين أدناه.

-- p_teachers فارغة (null) = كل معلمي المدرسة النشطين.
create or replace function public.send_meeting_task(p_title text, p_details text default null, p_due date default null, p_teachers uuid[] default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_id uuid;
  v_count int;
begin
  if v_school is null or not public.is_school_manager() then raise exception 'إرسال المهام للإدارة فقط'; end if;
  if coalesce(btrim(p_title), '') = '' then raise exception 'اكتب عنوان المهمة'; end if;
  insert into public.meeting_tasks (school_id, created_by, title, details, due_date)
  values (v_school, auth.uid(), btrim(p_title), nullif(btrim(p_details), ''), p_due) returning id into v_id;
  insert into public.meeting_task_recipients (task_id, teacher_id)
  select v_id, user_id from public.profiles
   where school_id = v_school and active and role = 'teacher' and (p_teachers is null or user_id = any(p_teachers));
  get diagnostics v_count = row_count;
  if v_count = 0 then raise exception 'لا يوجد معلمون لديهم حساب لإرسال المهمة إليهم'; end if;
  return v_id;
end $$;

-- p_done فارغ = تسجيل الاطلاع فقط.
create or replace function public.answer_meeting_task(p_task uuid, p_done boolean default null, p_reply text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.meeting_task_recipients r set
    seen_at = coalesce(r.seen_at, now()),
    done_at = case when p_done is null then r.done_at when p_done then coalesce(r.done_at, now()) else null end,
    reply = case when p_done is null then r.reply else nullif(btrim(p_reply), '') end
  where r.task_id = p_task and r.teacher_id = auth.uid()
    and public.meeting_task_school(p_task) = public.my_school_id();
  if not found then raise exception 'المهمة غير موجودة'; end if;
end $$;

revoke all on function public.is_meeting_recipient(uuid), public.meeting_task_school(uuid),
  public.send_meeting_task(text, text, date, uuid[]), public.answer_meeting_task(uuid, boolean, text) from public, anon;
grant execute on function public.is_meeting_recipient(uuid), public.meeting_task_school(uuid),
  public.send_meeting_task(text, text, date, uuid[]), public.answer_meeting_task(uuid, boolean, text) to authenticated;
grant select, delete on public.meeting_tasks to authenticated;
grant select on public.meeting_task_recipients to authenticated;

-- ===== migrations/067_teacher_tests.sql =====
-- 067: إعداد الاختبارات: بنك الأسئلة، وورقة الاختبار التشخيصي والفتري والنهائي التي يكتبها المعلم.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 066. آمن للتكرار، ولا يحذف أي بيانات.
--
-- الاختبار سرّي: لا يقرؤه ولا يعدّله إلا المعلم الذي كتبه، ولا تراه الإدارة ولا بقية المعلمين.

-- 1) اختبارات المعلم.
create table if not exists public.teacher_tests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null default auth.uid() references public.profiles(user_id) on delete cascade,
  kind text not null check (kind in ('diagnostic', 'periodic', 'final')),
  subject text not null default '' check (char_length(subject) <= 80),
  grade text not null default '' check (char_length(grade) <= 80),
  school_year smallint not null check (school_year between 1440 and 1500),
  term smallint not null check (term between 1 and 3),
  test_day date,
  minutes smallint check (minutes between 5 and 300),
  note text not null default '' check (char_length(note) <= 500),
  questions jsonb not null default '[]'::jsonb
    check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 100 and char_length(questions::text) <= 200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists teacher_tests_teacher_idx on public.teacher_tests (teacher_id, updated_at desc);
create index if not exists teacher_tests_school_idx on public.teacher_tests (school_id);
alter table public.teacher_tests enable row level security;

drop policy if exists teacher_tests_read on public.teacher_tests;
create policy teacher_tests_read on public.teacher_tests for select to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));
drop policy if exists teacher_tests_insert on public.teacher_tests;
create policy teacher_tests_insert on public.teacher_tests for insert to authenticated
  with check (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));
drop policy if exists teacher_tests_update on public.teacher_tests;
create policy teacher_tests_update on public.teacher_tests for update to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()))
  with check (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));
drop policy if exists teacher_tests_delete on public.teacher_tests;
create policy teacher_tests_delete on public.teacher_tests for delete to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));

revoke all on public.teacher_tests from anon, authenticated;
grant select, insert, update, delete on public.teacher_tests to authenticated;

-- 2) بنك أسئلة مدار: أسئلة جاهزة يقرؤها كل معلم ويختار منها، ولا يعدّلها أحد من البرنامج.
create table if not exists public.test_bank (
  code text primary key,
  subject text not null,
  grade text not null,
  term smallint not null check (term between 1 and 3),
  branch text not null default '',
  unit text not null,
  type text not null check (type in ('mcq', 'tf', 'fill', 'essay')),
  text text not null,
  options jsonb,
  answer jsonb not null,
  marks numeric(5,2) not null default 1 check (marks > 0)
);
alter table public.test_bank enable row level security;
drop policy if exists test_bank_read on public.test_bank;
create policy test_bank_read on public.test_bank for select to authenticated
  using ((select public.my_school_id()) is not null);
revoke all on public.test_bank from anon, authenticated;
grant select on public.test_bank to authenticated;

-- الدفعة الأولى: الدراسات الإسلامية، الثالث المتوسط، الفصل الأول. كُتبت لمدار ويراجعها المعلم قبل استخدامها.
insert into public.test_bank (code, subject, grade, term, branch, unit, type, text, options, answer, marks) values
  ('isl9-1-001', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'القضاء والقدر', 'mcq', 'الإيمان بالقدر ركن من أركان:', '["الصلاة", "الإسلام", "الإيمان", "الإحسان"]'::jsonb, '2'::jsonb, 1),
  ('isl9-1-002', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'القضاء والقدر', 'mcq', 'مراتب الإيمان بالقدر أربع: العلم والكتابة و:', '["الصبر والشكر", "الخوف والرجاء", "القول والعمل", "المشيئة والخلق"]'::jsonb, '3'::jsonb, 1),
  ('isl9-1-003', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'القضاء والقدر', 'mcq', 'حكم الصبر على المصيبة:', '["مكروه", "واجب", "مباح", "محرم"]'::jsonb, '1'::jsonb, 1),
  ('isl9-1-004', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'القضاء والقدر', 'mcq', 'حكم قول «لو» تسخطًا على القدر:', '["مباح", "واجب", "محرم", "مستحب"]'::jsonb, '2'::jsonb, 1),
  ('isl9-1-005', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'القضاء والقدر', 'tf', 'يجوز الاحتجاج بالقدر على فعل المعاصي.', null, 'false'::jsonb, 1),
  ('isl9-1-006', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'القضاء والقدر', 'tf', 'يجوز استعمال «لو» في تمني الخير.', null, 'true'::jsonb, 1),
  ('isl9-1-007', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'القضاء والقدر', 'fill', 'أكمل الحديث: «احرص على ما ينفعك، واستعن بالله ولا .........»', null, '"تعجز"'::jsonb, 1),
  ('isl9-1-008', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'القضاء والقدر', 'essay', 'اذكر مراتب الإيمان بالقدر الأربع.', null, '"العلم، والكتابة، والمشيئة، والخلق."'::jsonb, 2),
  ('isl9-1-009', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'نسبة النعم', 'mcq', 'الواجب على المسلم عند حصول النعمة:', '["نسبتها إلى الحظ", "نسبتها إلى الله وشكره عليها", "نسبتها إلى ذكائه", "السكوت عنها"]'::jsonb, '1'::jsonb, 1),
  ('isl9-1-010', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'نسبة النعم', 'mcq', 'الذي قال: ﴿إِنَّمَا أُوتِيتُهُ عَلَىٰ عِلْمٍ عِندِي﴾ هو:', '["هامان", "النمرود", "قارون", "فرعون"]'::jsonb, '2'::jsonb, 1),
  ('isl9-1-011', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'نسبة النعم', 'tf', 'نسبة النعمة إلى الله تعالى من شكرها.', null, 'true'::jsonb, 1),
  ('isl9-1-012', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'نسبة النعم', 'essay', 'كيف يشكر العبد ربه على نعمه؟', null, '"بالقلب اعترافًا بالنعمة، وباللسان ثناءً على الله، وبالجوارح باستعمالها في طاعته."'::jsonb, 2),
  ('isl9-1-013', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'سب مخلوقات الله', 'mcq', 'حكم سب الدهر:', '["مباح", "واجب", "مستحب", "محرم"]'::jsonb, '3'::jsonb, 1),
  ('isl9-1-014', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'سب مخلوقات الله', 'tf', 'نهى النبي ﷺ عن سب الريح.', null, 'true'::jsonb, 1),
  ('isl9-1-015', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'سب مخلوقات الله', 'fill', 'أكمل الحديث القدسي: «يؤذيني ابن آدم، يسب .........»', null, '"الدهر"'::jsonb, 1),
  ('isl9-1-016', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'السحر', 'mcq', 'عدّ النبي ﷺ السحر من:', '["المباحات", "السبع الموبقات", "المكروهات", "صغائر الذنوب"]'::jsonb, '1'::jsonb, 1),
  ('isl9-1-017', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'السحر', 'tf', 'يجوز الذهاب إلى الساحر لفك السحر.', null, 'false'::jsonb, 1),
  ('isl9-1-018', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'السحر', 'essay', 'ما العلاج المشروع لمن أصابه السحر؟', null, '"الرقية الشرعية بالقرآن الكريم والأدعية النبوية، والأدوية المباحة."'::jsonb, 2),
  ('isl9-1-019', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'الكهانة والعرافة', 'mcq', 'الكاهن هو من:', '["يعلّم الناس القرآن", "يعالج بالدواء المباح", "يدّعي معرفة الغيب", "يحسب أوقات الصلاة"]'::jsonb, '2'::jsonb, 1),
  ('isl9-1-020', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'الكهانة والعرافة', 'tf', 'لا يعلم الغيب إلا الله تعالى.', null, 'true'::jsonb, 1),
  ('isl9-1-021', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'الكهانة والعرافة', 'fill', 'أكمل الحديث: «من أتى عرافًا فسأله عن شيء لم تُقبل له صلاة ......... ليلة»', null, '"أربعين"'::jsonb, 1),
  ('isl9-1-022', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'التنجيم', 'mcq', 'حكم تصديق أبراج الحظ:', '["مباح", "واجب", "مستحب", "محرم"]'::jsonb, '3'::jsonb, 1),
  ('isl9-1-023', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'التنجيم', 'tf', 'تعلّم علم الفلك لمعرفة القبلة وأوقات الصلاة جائز.', null, 'true'::jsonb, 1),
  ('isl9-1-024', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التوحيد', 'التنجيم', 'essay', 'ما الفرق بين التنجيم وعلم الفلك؟', null, '"التنجيم ادعاء معرفة الغيب والحوادث بالنجوم وهو محرم، وعلم الفلك دراسة حركة الأجرام للانتفاع بها في الأوقات والجهات وهو جائز."'::jsonb, 2),
  ('isl9-1-025', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الحجرات', 'mcq', 'معنى قوله تعالى: ﴿فَتَبَيَّنُوا﴾:', '["صدّقوه مباشرة", "تثبّتوا من الخبر", "أسرعوا بنشره", "اتركوا السؤال عنه"]'::jsonb, '1'::jsonb, 1),
  ('isl9-1-026', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الحجرات', 'mcq', 'شبّه الله تعالى الغيبة في سورة الحجرات بـ:', '["بيت العنكبوت", "شرب الماء الحار", "المشي في الظلام", "أكل لحم الأخ ميتًا"]'::jsonb, '3'::jsonb, 1),
  ('isl9-1-027', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الحجرات', 'mcq', 'ميزان التفاضل بين الناس عند الله:', '["الجاه", "النسب", "التقوى", "المال"]'::jsonb, '2'::jsonb, 1),
  ('isl9-1-028', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الحجرات', 'tf', 'نهت سورة الحجرات عن السخرية واللمز والتنابز بالألقاب.', null, 'true'::jsonb, 1),
  ('isl9-1-029', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الحجرات', 'tf', 'رفع الصوت فوق صوت النبي ﷺ من الأدب معه.', null, 'false'::jsonb, 1),
  ('isl9-1-030', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الحجرات', 'fill', 'أكمل الآية: ﴿إِنَّمَا الْمُؤْمِنُونَ .........﴾', null, '"إخوة"'::jsonb, 1),
  ('isl9-1-031', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الكهف: أصحاب الكهف', 'mcq', 'لبث أصحاب الكهف في كهفهم:', '["مئة سنة", "أربعين سنة", "ثلاث مئة وتسع سنين", "ألف سنة"]'::jsonb, '2'::jsonb, 1),
  ('isl9-1-032', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الكهف: أصحاب الكهف', 'tf', 'أصحاب الكهف فتية آمنوا بربهم.', null, 'true'::jsonb, 1),
  ('isl9-1-033', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الكهف: أصحاب الكهف', 'essay', 'ما سبب لجوء الفتية إلى الكهف؟', null, '"الفرار بدينهم من قومهم المشركين."'::jsonb, 2),
  ('isl9-1-034', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الكهف: صاحب الجنتين والحياة الدنيا', 'mcq', 'اغترّ صاحب الجنتين بـ:', '["علمه وعبادته", "صبره", "تواضعه", "كثرة ماله وأنصاره"]'::jsonb, '3'::jsonb, 1),
  ('isl9-1-035', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الكهف: صاحب الجنتين والحياة الدنيا', 'fill', 'أكمل الآية: ﴿الْمَالُ وَالْبَنُونَ زِينَةُ الْحَيَاةِ .........﴾', null, '"الدنيا"'::jsonb, 1),
  ('isl9-1-036', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الكهف: موسى والخضر', 'mcq', 'العبد الصالح الذي رحل إليه موسى عليه السلام ليتعلم منه هو:', '["الخضر", "ذو القرنين", "لقمان", "هارون"]'::jsonb, '0'::jsonb, 1),
  ('isl9-1-037', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الكهف: موسى والخضر', 'essay', 'لماذا خرق الخضر السفينة؟', null, '"ليعيبها فلا يأخذها الملك الظالم الذي كان يأخذ كل سفينة صالحة غصبًا، وكانت لمساكين يعملون في البحر."'::jsonb, 2),
  ('isl9-1-038', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الكهف: ذو القرنين وختام السورة', 'mcq', 'بنى ذو القرنين السد ليمنع فساد:', '["يأجوج ومأجوج", "أصحاب الأيكة", "قوم عاد", "قوم ثمود"]'::jsonb, '0'::jsonb, 1),
  ('isl9-1-039', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'التفسير', 'سورة الكهف: ذو القرنين وختام السورة', 'fill', 'أكمل الآية: ﴿كَانَتْ لَهُمْ جَنَّاتُ ......... نُزُلًا﴾', null, '"الفردوس"'::jsonb, 1),
  ('isl9-1-040', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الحديث', 'من أعمال القلوب', 'mcq', 'الإخلاص هو:', '["إظهار العمل للناس", "قصد وجه الله وحده بالعمل", "إتقان العمل ليمدحه الناس", "كثرة العمل"]'::jsonb, '1'::jsonb, 1),
  ('isl9-1-041', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الحديث', 'من أعمال القلوب', 'fill', 'أكمل الحديث: «إنما الأعمال .........»', null, '"بالنيات"'::jsonb, 1),
  ('isl9-1-042', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الحديث', 'من أعمال القلوب', 'fill', 'أكمل الحديث: «نعمتان مغبون فيهما كثير من الناس: الصحة و.........»', null, '"الفراغ"'::jsonb, 1),
  ('isl9-1-043', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الحديث', 'المسؤولية في الإسلام', 'tf', 'مسؤولية الرعاية خاصة بالحاكم ولا تشمل الأب والأم.', null, 'false'::jsonb, 1),
  ('isl9-1-044', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الحديث', 'المسؤولية في الإسلام', 'fill', 'أكمل الحديث: «كلكم راعٍ، وكلكم مسؤول عن .........»', null, '"رعيته"'::jsonb, 1),
  ('isl9-1-045', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الحديث', 'المسؤولية في الإسلام', 'fill', 'أكمل الحديث: «من كان يؤمن بالله واليوم الآخر فليقل خيرًا أو .........»', null, '"ليصمت"'::jsonb, 1),
  ('isl9-1-046', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الحديث', 'أخلاق وسلوك رغّب فيها الإسلام', 'mcq', 'أكمل الحديث: «ما نقصت صدقة من .........»', '["قوة", "مال", "علم", "عمر"]'::jsonb, '1'::jsonb, 1),
  ('isl9-1-047', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الحديث', 'أخلاق وسلوك رغّب فيها الإسلام', 'tf', 'التواضع لله ينقص من قدر صاحبه.', null, 'false'::jsonb, 1),
  ('isl9-1-048', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الحديث', 'أخلاق وسلوك رغّب فيها الإسلام', 'fill', 'أكمل الحديث: «قل آمنت بالله، ثم .........»', null, '"استقم"'::jsonb, 1),
  ('isl9-1-049', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الحديث', 'الدلالة على الخير', 'fill', 'أكمل الحديث: «من دلّ على خير فله مثل أجر .........»', null, '"فاعله"'::jsonb, 1),
  ('isl9-1-050', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الحديث', 'الدلالة على الخير', 'fill', 'أكمل الحديث: «الدين .........»', null, '"النصيحة"'::jsonb, 1),
  ('isl9-1-051', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الحديث', 'الدلالة على الخير', 'essay', 'اذكر ثلاثة من آداب النصيحة.', null, '"الإخلاص لله، والرفق في القول، وأن تكون في السر."'::jsonb, 2),
  ('isl9-1-052', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الأطعمة والأشربة', 'mcq', 'الأصل في الأطعمة:', '["الوجوب", "التحريم", "الكراهة", "الحل"]'::jsonb, '3'::jsonb, 1),
  ('isl9-1-053', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الأطعمة والأشربة', 'mcq', 'يحل من الميتة:', '["السمك والجراد", "الدجاج والحمام", "الغنم والبقر", "الإبل"]'::jsonb, '0'::jsonb, 1),
  ('isl9-1-054', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الأطعمة والأشربة', 'tf', 'يجوز أكل كل ذي ناب من السباع.', null, 'false'::jsonb, 1),
  ('isl9-1-055', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الأطعمة والأشربة', 'tf', 'كل مسكر حرام.', null, 'true'::jsonb, 1),
  ('isl9-1-056', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الذكاة', 'mcq', 'السنة في تذكية الإبل:', '["الخنق", "النحر", "الضرب", "الصعق"]'::jsonb, '1'::jsonb, 1),
  ('isl9-1-057', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الذكاة', 'fill', 'يقول الذابح عند الذبح: ......... والله أكبر.', null, '"بسم الله"'::jsonb, 1),
  ('isl9-1-058', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الضيافة وآداب الطعام والشراب', 'tf', 'من السنة الأكل والشرب باليمين.', null, 'true'::jsonb, 1),
  ('isl9-1-059', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الضيافة وآداب الطعام والشراب', 'essay', 'اذكر ثلاثة من آداب الطعام.', null, '"التسمية، والأكل باليمين، والأكل مما يلي الآكل."'::jsonb, 2),
  ('isl9-1-060', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الاضطرار والتداوي', 'mcq', 'يأكل المضطر من الميتة:', '["مرة كل يوم", "ما شاء بلا حد", "لا يجوز له مطلقًا", "بقدر ما يدفع الضرورة"]'::jsonb, '3'::jsonb, 1),
  ('isl9-1-061', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الاضطرار والتداوي', 'tf', 'يجوز التداوي بالخمر.', null, 'false'::jsonb, 1),
  ('isl9-1-062', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الصيد والتعامل مع الحيوان', 'tf', 'يجوز اتخاذ الحيوان الحي هدفًا للتدرب على الرمي.', null, 'false'::jsonb, 1),
  ('isl9-1-063', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الصيد والتعامل مع الحيوان', 'essay', 'اذكر حقين من حقوق الحيوان في الإسلام.', null, '"إطعامه وسقيه، وعدم تعذيبه أو تحميله ما لا يطيق."'::jsonb, 2),
  ('isl9-1-064', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الأيمان والنذور', 'mcq', 'يُطعم الحانث في يمينه كفارةً:', '["مسكينًا واحدًا", "عشرة مساكين", "ثلاثة مساكين", "ستين مسكينًا"]'::jsonb, '1'::jsonb, 1),
  ('isl9-1-065', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الأيمان والنذور', 'mcq', 'من عجز عن الإطعام والكسوة والعتق في كفارة اليمين:', '["يصوم يومًا واحدًا", "يصوم ثلاثة أيام", "يصوم شهرين", "لا شيء عليه"]'::jsonb, '1'::jsonb, 1),
  ('isl9-1-066', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الأيمان والنذور', 'mcq', 'حكم النذر لغير الله تعالى:', '["واجب", "مباح", "مستحب", "شرك"]'::jsonb, '3'::jsonb, 1),
  ('isl9-1-067', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الأيمان والنذور', 'tf', 'يجوز الحلف بغير الله تعالى.', null, 'false'::jsonb, 1),
  ('isl9-1-068', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الأيمان والنذور', 'tf', 'يجب الوفاء بنذر المعصية.', null, 'false'::jsonb, 1),
  ('isl9-1-069', 'الدراسات الإسلامية', 'الثالث المتوسط', 1, 'الفقه', 'الأيمان والنذور', 'tf', 'من حلف على شيء ثم رأى غيره خيرًا منه فعل الخير وكفّر عن يمينه.', null, 'true'::jsonb, 1)
on conflict (code) do update set subject = excluded.subject, grade = excluded.grade, term = excluded.term, branch = excluded.branch,
  unit = excluded.unit, type = excluded.type, text = excluded.text, options = excluded.options, answer = excluded.answer, marks = excluded.marks;

notify pgrst, 'reload schema';

-- ===== migrations/068_teacher_bank.sql =====
-- 068: توسيع بنك أسئلة المعلم، والنماذج الجاهزة.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 067_teacher_tests.sql.
-- آمن للتكرار. لا يحذف أسئلة الدفعة الأولى (isl9-1-*).
-- بعده نفّذ بالترتيب:
--   supabase/seed/068_seed_bank_primary.sql
--   supabase/seed/068_seed_bank_intermediate.sql
--   supabase/seed/068_seed_bank_secondary.sql
--   supabase/seed/068_seed_forms_primary.sql
--   supabase/seed/068_seed_forms_intermediate.sql
--   supabase/seed/068_seed_forms_secondary.sql
--
-- البنك والنماذج محتوى مشترك يقرؤه كل معلم في مدرسة، ولا يعدّله أحد من البرنامج.
-- اختبارات المعلم تبقى سرّية كما في 067.

alter table public.test_bank add column if not exists needs_review boolean not null default true;
update public.test_bank set needs_review = true where needs_review is distinct from true;

create index if not exists test_bank_grade_subject_term_idx on public.test_bank (grade, subject, term);

create table if not exists public.test_forms (
  code text primary key,
  subject text not null,
  grade text not null,
  term smallint not null check (term between 1 and 3),
  kind text not null check (kind in ('diagnostic', 'periodic', 'final')),
  variant text not null default '',
  title text not null,
  minutes smallint not null check (minutes between 5 and 300),
  total_marks numeric(6,2) not null check (total_marks > 0),
  note text not null default '',
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 100),
  needs_review boolean not null default true
);
create index if not exists test_forms_grade_subject_term_idx on public.test_forms (grade, subject, term, kind);
alter table public.test_forms enable row level security;
drop policy if exists test_forms_read on public.test_forms;
create policy test_forms_read on public.test_forms for select to authenticated
  using ((select public.my_school_id()) is not null);
revoke all on public.test_forms from anon, authenticated;
grant select on public.test_forms to authenticated;

notify pgrst, 'reload schema';

-- بذرة البنك والنماذج كبيرة، وتُنفَّذ بعد هذا الملف من supabase/seed بالترتيب:
-- 068_seed_bank_primary.sql ثم intermediate ثم secondary، ثم ملفات النماذج الثلاثة.
