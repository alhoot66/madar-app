-- 057: الإدارة الصفية للمعلم: نقاط المشاركة، وملاحظات الحصة، ومخطط جلوس الفصل.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 047. آمن للتكرار، ولا يغيّر أي بيانات موجودة.
--   - المعلم يكتب لطلاب فصوله فقط، ولا يرى إلا ما كتبه هو.
--   - الإدارة تقرأ نقاط المشاركة. ملاحظات الحصة ومخطط الجلوس خاصان بالمعلم.

-- 1) نقاط المشاركة: صف لكل نقطة، فيمكن جمعها لاحقًا لأي فترة أو مادة (مثل الدرجات).
create table if not exists public.participation_points (
  id uuid primary key default gen_random_uuid(), -- يولّده الجهاز، فإعادة الرفع بعد انقطاع لا تكرر النقطة
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  teacher_id uuid default auth.uid() references public.profiles(user_id) on delete set null, -- النقاط تبقى بعد خروج المعلم
  points smallint not null default 1 check (points between 1 and 10),
  day date not null,
  created_at timestamptz not null default now()
);
create index if not exists participation_points_student_idx on public.participation_points (student_id, day);
create index if not exists participation_points_teacher_idx on public.participation_points (teacher_id, class_id);
create index if not exists participation_points_school_idx on public.participation_points (school_id, day);
alter table public.participation_points enable row level security;

drop policy if exists participation_points_read on public.participation_points;
create policy participation_points_read on public.participation_points for select to authenticated
  using (school_id = (select public.my_school_id()) and (teacher_id = (select auth.uid()) or (select public.is_school_manager())));
drop policy if exists participation_points_insert on public.participation_points;
create policy participation_points_insert on public.participation_points for insert to authenticated
  with check (
    school_id = (select public.my_school_id()) and teacher_id = (select auth.uid())
    and public.can_access_student(student_id) and public.can_access_class(class_id)
    and (subject_id is null or exists (select 1 from public.subjects s where s.id = subject_id and s.school_id = (select public.my_school_id())))
  );
drop policy if exists participation_points_delete on public.participation_points;
create policy participation_points_delete on public.participation_points for delete to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));

-- 2) ملاحظة سريعة أثناء الحصة: لا يراها إلا المعلم الذي كتبها.
create table if not exists public.classroom_notes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  teacher_id uuid not null default auth.uid() references public.profiles(user_id) on delete cascade,
  note text not null check (char_length(btrim(note)) between 1 and 300),
  day date not null,
  created_at timestamptz not null default now()
);
create index if not exists classroom_notes_teacher_idx on public.classroom_notes (teacher_id, student_id);
create index if not exists classroom_notes_student_idx on public.classroom_notes (student_id);
alter table public.classroom_notes enable row level security;

drop policy if exists classroom_notes_read on public.classroom_notes;
create policy classroom_notes_read on public.classroom_notes for select to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));
drop policy if exists classroom_notes_insert on public.classroom_notes;
create policy classroom_notes_insert on public.classroom_notes for insert to authenticated
  with check (
    school_id = (select public.my_school_id()) and teacher_id = (select auth.uid())
    and public.can_access_student(student_id) and public.can_access_class(class_id)
  );
drop policy if exists classroom_notes_delete on public.classroom_notes;
create policy classroom_notes_delete on public.classroom_notes for delete to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));

-- 3) مخطط الجلوس: لكل معلم مخططه لكل فصل. seats قائمة بأرقام الطلاب بترتيب المقاعد، والمقعد الفارغ null.
create table if not exists public.classroom_seats (
  teacher_id uuid not null default auth.uid() references public.profiles(user_id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  cols smallint not null check (cols between 2 and 8),
  seats jsonb not null check (jsonb_typeof(seats) = 'array' and jsonb_array_length(seats) <= 200),
  updated_at timestamptz not null default now(),
  primary key (teacher_id, class_id)
);
create index if not exists classroom_seats_class_idx on public.classroom_seats (class_id);
alter table public.classroom_seats enable row level security;

drop policy if exists classroom_seats_read on public.classroom_seats;
create policy classroom_seats_read on public.classroom_seats for select to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()));
drop policy if exists classroom_seats_insert on public.classroom_seats;
create policy classroom_seats_insert on public.classroom_seats for insert to authenticated
  with check (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()) and public.can_access_class(class_id));
drop policy if exists classroom_seats_update on public.classroom_seats;
create policy classroom_seats_update on public.classroom_seats for update to authenticated
  using (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()))
  with check (school_id = (select public.my_school_id()) and teacher_id = (select auth.uid()) and public.can_access_class(class_id));

revoke all on public.participation_points, public.classroom_notes, public.classroom_seats from anon, authenticated;
grant select, insert, delete on public.participation_points, public.classroom_notes to authenticated;
grant select, insert, update on public.classroom_seats to authenticated;

notify pgrst, 'reload schema';
