-- 056: الدرجات والكشوف: توزيع الدرجات لكل فصل ومادة، ورصد المعلم، ومتابعة الإدارة.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 055. آمن للتكرار، ولا يحذف أي بيانات.
--
--   - المعلم يرصد ويقرأ درجات مواده في فصوله فقط (من الإسناد أو الجدول المعتمد).
--   - الإدارة تقرأ درجات كل المدرسة، ولا تعدّل إلا ما أُسند إليها تدريسه.
--   - الكتابة عبر الدالتين save_grade_sheet و save_grades فقط.
--   - الدرجة تتبع الطالب والمادة، فلو نُقل إلى فصل آخر انتقلت درجاته معه.

-- 1) توزيع الدرجات: items = [{"key":"short","name":"اختبارات قصيرة","max":20}, ...]
create table if not exists public.grade_sheets (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null,
  subject_id uuid not null,
  school_year smallint not null check (school_year between 1440 and 1500),
  term smallint not null check (term between 1 and 3),
  items jsonb not null,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  unique (class_id, subject_id, school_year, term),
  foreign key (class_id, school_id) references public.classes(id, school_id) on delete cascade,
  foreign key (subject_id, school_id) references public.subjects(id, school_id) on delete cascade
);
create index if not exists grade_sheets_school_idx on public.grade_sheets (school_id, school_year, term);

-- 2) الدرجات: صف لكل طالب ومادة وبند. جدول grades القديم فارغ وغير مستخدم، ولا نلمسه.
--    قيد الطالب مؤجل: حذف طالب له درجات يُرفض (فيُعرض إخراجه مع بقاء سجله)، وحذف المدرسة كلها ينجح.
create table if not exists public.grade_scores (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null,
  subject_id uuid not null,
  school_year smallint not null check (school_year between 1440 and 1500),
  term smallint not null check (term between 1 and 3),
  item text not null check (char_length(item) between 1 and 40),
  score numeric(6,2) not null check (score >= 0 and score <= max_score),
  max_score numeric(6,2) not null,
  recorded_by uuid,
  recorded_at timestamptz not null default now(),
  unique (student_id, subject_id, school_year, term, item),
  foreign key (student_id, school_id) references public.students(id, school_id) deferrable initially deferred,
  foreign key (subject_id, school_id) references public.subjects(id, school_id) deferrable initially deferred
);
create index if not exists grade_scores_school_term_idx on public.grade_scores (school_id, school_year, term);

-- 3) هل الحساب الحالي يدرّس هذه المادة في هذا الفصل؟
create or replace function public.can_grade(p_class_id uuid, p_subject_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.classes c
                  where c.id = p_class_id and c.school_id = public.my_school_id())
     and (exists (select 1 from public.teacher_assignments a
                   where a.class_id = p_class_id and a.subject_id = p_subject_id and a.teacher_id = (select auth.uid()))
       or exists (select 1 from public.timetable t
                   where t.class_id = p_class_id and t.subject_id = p_subject_id and t.teacher_id = (select auth.uid())))
$$;

create or replace function public.can_read_grade(p_student_id uuid, p_subject_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.students s
                  where s.id = p_student_id and public.can_grade(s.class_id, p_subject_id))
$$;

-- 4) القراءة فقط عبر الجداول. لا سياسات كتابة.
alter table public.grade_sheets enable row level security;
alter table public.grade_scores enable row level security;
drop policy if exists grade_sheets_read on public.grade_sheets;
create policy grade_sheets_read on public.grade_sheets for select to authenticated
  using (school_id = (select public.my_school_id())
         and ((select public.is_school_manager()) or public.can_grade(class_id, subject_id)));
drop policy if exists grade_scores_read on public.grade_scores;
create policy grade_scores_read on public.grade_scores for select to authenticated
  using (school_id = (select public.my_school_id())
         and ((select public.is_school_manager()) or public.can_read_grade(student_id, subject_id)));

-- 5) حفظ التوزيع. حذف بند فيه درجات يحتاج p_drop_scores = true.
create or replace function public.save_grade_sheet(
  p_class_id uuid, p_subject_id uuid, p_year int, p_term int, p_items jsonb, p_drop_scores boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_items jsonb;
  v_n int;
  r record;
begin
  if not coalesce(public.can_grade(p_class_id, p_subject_id), false) then raise exception 'هذه المادة في هذا الفصل ليست مسندة إليك'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'توزيع الدرجات غير صحيح'; end if;
  v_n := jsonb_array_length(p_items);
  if v_n < 1 or v_n > 12 then raise exception 'عدد البنود من 1 إلى 12'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) e
              where coalesce(e->>'key', '') !~ '^[a-z0-9_]{1,40}$'
                 or char_length(trim(coalesce(e->>'name', ''))) not between 1 and 60
                 or jsonb_typeof(e->'max') is distinct from 'number') then
    raise exception 'اكتب اسمًا ودرجة لكل بند';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) e where (e->>'max')::numeric not between 0.5 and 100) then
    raise exception 'درجة كل بند من نصف درجة إلى 100';
  end if;
  if (select count(distinct e->>'key') from jsonb_array_elements(p_items) e) < v_n
     or (select count(distinct trim(e->>'name')) from jsonb_array_elements(p_items) e) < v_n then
    raise exception 'يوجد بندان بالاسم نفسه';
  end if;
  select jsonb_agg(jsonb_build_object('key', e->>'key', 'name', trim(e->>'name'), 'max', round((e->>'max')::numeric, 2)) order by o)
    into v_items from jsonb_array_elements(p_items) with ordinality x(e, o);

  -- درجة مرصودة أكبر من الحد الجديد
  for r in
    select e->>'name' as name, max(g.score) as top
      from jsonb_array_elements(v_items) e
      join public.grade_scores g on g.item = e->>'key'
      join public.students s on s.id = g.student_id
     where s.class_id = p_class_id and g.subject_id = p_subject_id and g.school_year = p_year and g.term = p_term
       and g.score > (e->>'max')::numeric
     group by 1 limit 1
  loop
    raise exception 'في بند «%» طالب درجته %، فلا تجعل درجة البند أقل منها', r.name, trim_scale(r.top);
  end loop;

  -- بنود حُذفت من التوزيع
  if exists (select 1 from public.grade_scores g join public.students s on s.id = g.student_id
              where s.class_id = p_class_id and g.subject_id = p_subject_id and g.school_year = p_year and g.term = p_term
                and not exists (select 1 from jsonb_array_elements(v_items) e where e->>'key' = g.item)) then
    if not p_drop_scores then raise exception 'البند المحذوف فيه درجات مرصودة' using errcode = 'MD001'; end if;
    delete from public.grade_scores g using public.students s
     where s.id = g.student_id and s.class_id = p_class_id and g.subject_id = p_subject_id
       and g.school_year = p_year and g.term = p_term
       and not exists (select 1 from jsonb_array_elements(v_items) e where e->>'key' = g.item);
  end if;

  insert into public.grade_sheets(school_id, class_id, subject_id, school_year, term, items, updated_by)
  values (v_school, p_class_id, p_subject_id, p_year, p_term, v_items, (select auth.uid()))
  on conflict (class_id, subject_id, school_year, term)
  do update set items = excluded.items, updated_by = excluded.updated_by, updated_at = now();

  update public.grade_scores g set max_score = (e->>'max')::numeric
    from jsonb_array_elements(v_items) e, public.students s
   where s.id = g.student_id and s.class_id = p_class_id and g.subject_id = p_subject_id
     and g.school_year = p_year and g.term = p_term and g.item = e->>'key'
     and g.max_score <> (e->>'max')::numeric;
end $$;

-- 6) حفظ الدرجات: p_rows = [{"student":"...","item":"short","score":18}]، و score فارغة تمسح الدرجة.
create or replace function public.save_grades(
  p_class_id uuid, p_subject_id uuid, p_year int, p_term int, p_rows jsonb
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_school uuid := public.my_school_id();
  v_items jsonb;
  v_max numeric;
  v_score numeric;
  v_n int := 0;
  r record;
begin
  if not coalesce(public.can_grade(p_class_id, p_subject_id), false) then raise exception 'هذه المادة في هذا الفصل ليست مسندة إليك'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 2000 then raise exception 'بيانات الدرجات غير صحيحة'; end if;
  select items into v_items from public.grade_sheets
   where class_id = p_class_id and subject_id = p_subject_id and school_year = p_year and term = p_term for share;
  if v_items is null then raise exception 'احفظ توزيع الدرجات أولًا'; end if;

  for r in select (e->>'student')::uuid as student, e->>'item' as item, e->>'score' as score from jsonb_array_elements(p_rows) e loop
    if not exists (select 1 from public.students s where s.id = r.student and s.class_id = p_class_id) then
      raise exception 'طالب لم يعد في هذا الفصل. حدّث الصفحة';
    end if;
    if r.score is null then
      delete from public.grade_scores where student_id = r.student and subject_id = p_subject_id
        and school_year = p_year and term = p_term and item = r.item;
    else
      select (e->>'max')::numeric into v_max from jsonb_array_elements(v_items) e where e->>'key' = r.item;
      if v_max is null then raise exception 'تغيّر توزيع الدرجات. حدّث الصفحة'; end if;
      v_score := round(r.score::numeric, 2);
      if v_score < 0 or v_score > v_max then raise exception 'درجة أكبر من درجة البند (%)', trim_scale(v_max); end if;
      insert into public.grade_scores(school_id, student_id, subject_id, recorded_by, item, score, max_score, school_year, term)
      values (v_school, r.student, p_subject_id, (select auth.uid()), r.item, v_score, v_max, p_year, p_term)
      on conflict (student_id, subject_id, school_year, term, item)
      do update set score = excluded.score, max_score = excluded.max_score, recorded_by = excluded.recorded_by, recorded_at = now();
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- 7) تقدّم الرصد: لكل فصل ومادة لها توزيع محفوظ. الإدارة ترى الكل، والمعلم مواده فقط.
create or replace function public.grade_progress(p_year int, p_term int)
returns table (class_id uuid, subject_id uuid, students int, complete int, scores int, average numeric, max_total numeric, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with sh as (
    select g.*, jsonb_array_length(g.items) as n,
           (select sum((e->>'max')::numeric) from jsonb_array_elements(g.items) e) as total
      from public.grade_sheets g
     where g.school_id = public.my_school_id() and g.school_year = p_year and g.term = p_term
       and (public.is_school_manager() or public.can_grade(g.class_id, g.subject_id))
  ), per as (
    select sh.id, s.id as student, count(g.id)::int as c, sum(g.score) as sum, max(g.recorded_at) as last
      from sh
      join public.students s on s.class_id = sh.class_id
      left join public.grade_scores g on g.student_id = s.id and g.subject_id = sh.subject_id
           and g.school_year = p_year and g.term = p_term
           and exists (select 1 from jsonb_array_elements(sh.items) e where e->>'key' = g.item)
     group by sh.id, s.id
  )
  select sh.class_id, sh.subject_id, count(per.student)::int,
         (count(*) filter (where per.c = sh.n))::int, coalesce(sum(per.c), 0)::int,
         round(avg(per.sum) filter (where per.c = sh.n), 1), sh.total, greatest(sh.updated_at, max(per.last))
    from sh left join per on per.id = sh.id
   group by sh.id, sh.class_id, sh.subject_id, sh.total, sh.updated_at
$$;

revoke all on function public.can_grade(uuid, uuid) from public, anon;
revoke all on function public.can_read_grade(uuid, uuid) from public, anon;
revoke all on function public.save_grade_sheet(uuid, uuid, int, int, jsonb, boolean) from public, anon;
revoke all on function public.save_grades(uuid, uuid, int, int, jsonb) from public, anon;
revoke all on function public.grade_progress(int, int) from public, anon;
grant execute on function public.can_grade(uuid, uuid) to authenticated;
grant execute on function public.can_read_grade(uuid, uuid) to authenticated;
grant execute on function public.save_grade_sheet(uuid, uuid, int, int, jsonb, boolean) to authenticated;
grant execute on function public.save_grades(uuid, uuid, int, int, jsonb) to authenticated;
grant execute on function public.grade_progress(int, int) to authenticated;
grant select on public.grade_sheets, public.grade_scores to authenticated;
