-- تكملة 038: requester_name عمود قديم إلزامي، والمشغّل approval_requester_stamp يضع فيه NULL
-- لأن التطبيق يرسل requested_by لا requester_id، فيُرفض كل طلب. آمن للتكرار.
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'approval_requests' and column_name = 'requester_name') then
    alter table public.approval_requests alter column requester_name drop not null;
  end if;
end $$;
