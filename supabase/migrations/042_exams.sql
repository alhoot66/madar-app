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
