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
