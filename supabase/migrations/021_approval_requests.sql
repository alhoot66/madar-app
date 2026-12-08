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
