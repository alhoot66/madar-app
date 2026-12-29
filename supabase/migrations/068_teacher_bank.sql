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
