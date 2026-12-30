-- 071: «توقيعي»، توقيع مدير المدرسة على الأوراق التي يعتمدها بنفسه.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 070. آمن للتكرار، ولا يغيّر أي بيانات موجودة.
--
-- القواعد (مفروضة هنا لا في الصفحة فقط):
--   - التوقيع يقرؤه ويضيفه ويحذفه حساب المدير نفسه فقط. لا الوكيل ولا المرشد ولا المعلم ولا مدرسة أخرى.
--   - لا يعود التوقيع لورقة إلا إذا اعتمدها المدير، وبالمحتوى نفسه الذي اعتمده: أي تغيّر في الورقة يغيّر بصمتها فيلزم اعتماد جديد.
--   - تغيير التوقيع أو حذفه يوقف الاعتمادات السابقة.
-- هذا توقيع داخلي على أوراق المدرسة، وليس توقيعًا رقميًا موثقًا من جهة معتمدة.

create table if not exists public.principal_signatures (
  user_id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  image text not null check (image like 'data:image/png;base64,%' and char_length(image) <= 400000),
  updated_at timestamptz not null default now()
);

create table if not exists public.signed_sheets (
  signer_id uuid not null references auth.users(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  sheet_key text not null check (char_length(sheet_key) between 1 and 200),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  title text not null check (char_length(title) between 1 and 300),
  signed_at timestamptz not null default now(),
  primary key (signer_id, school_id, sheet_key, content_hash)
);

alter table public.principal_signatures enable row level security;
alter table public.signed_sheets enable row level security;
revoke all on public.principal_signatures, public.signed_sheets from public, anon, authenticated;
grant select on public.principal_signatures, public.signed_sheets to authenticated;

-- مدير مدرسة فعلي (المعلم بلا مدرسة دوره admin في مساحته، ولا توقيع له هنا).
create or replace function public.my_principal_school() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.school_id from public.profiles p join public.schools s on s.id = p.school_id
   where p.user_id = (select auth.uid()) and p.active and p.role = 'admin' and not coalesce(s.solo, false)
$$;
revoke all on function public.my_principal_school() from public, anon;
grant execute on function public.my_principal_school() to authenticated;

drop policy if exists principal_signatures_own on public.principal_signatures;
create policy principal_signatures_own on public.principal_signatures for select to authenticated
  using (user_id = (select auth.uid()) and school_id = (select public.my_principal_school()));
drop policy if exists signed_sheets_own on public.signed_sheets;
create policy signed_sheets_own on public.signed_sheets for select to authenticated
  using (signer_id = (select auth.uid()) and school_id = (select public.my_principal_school()));
-- لا سياسات كتابة: الكتابة عبر الدوال أدناه فقط.

create or replace function public.save_my_signature(p_image text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_school uuid := public.my_principal_school();
begin
  if v_school is null then raise exception 'التوقيع لمدير المدرسة فقط'; end if;
  insert into public.principal_signatures as s (user_id, school_id, image) values (auth.uid(), v_school, p_image)
    on conflict (user_id) do update set school_id = excluded.school_id, image = excluded.image, updated_at = now();
end $$;

create or replace function public.delete_my_signature() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_principal_school() is null then raise exception 'التوقيع لمدير المدرسة فقط'; end if;
  delete from public.principal_signatures where user_id = auth.uid();
end $$;

-- اعتماد ورقة واحدة بمحتواها الحالي.
create or replace function public.sign_sheet(p_key text, p_hash text, p_title text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_school uuid := public.my_principal_school();
begin
  if v_school is null then raise exception 'الاعتماد لمدير المدرسة فقط'; end if;
  if not exists (select 1 from public.principal_signatures where user_id = auth.uid() and school_id = v_school) then
    raise exception 'أضف توقيعك أولًا من صفحة «توقيعي»';
  end if;
  insert into public.signed_sheets (signer_id, school_id, sheet_key, content_hash, title)
  values (auth.uid(), v_school, p_key, p_hash, p_title)
    on conflict (signer_id, school_id, sheet_key, content_hash) do update set signed_at = now(), title = excluded.title;
end $$;

create or replace function public.unsign_sheet(p_key text, p_hash text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_school uuid := public.my_principal_school();
begin
  if v_school is null then raise exception 'الاعتماد لمدير المدرسة فقط'; end if;
  delete from public.signed_sheets where signer_id = auth.uid() and school_id = v_school and sheet_key = p_key and content_hash = p_hash;
end $$;

-- توقيع ورقة معتمدة وتاريخ اعتمادها. لا يعيد شيئًا إن لم تُعتمد، أو تغيّرت، أو تغيّر التوقيع بعدها.
create or replace function public.sheet_signature(p_key text, p_hash text) returns table (image text, signed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select g.image, d.signed_at
    from public.signed_sheets d join public.principal_signatures g on g.user_id = d.signer_id and g.school_id = d.school_id
   where d.signer_id = (select auth.uid()) and d.school_id = (select public.my_principal_school())
     and d.sheet_key = p_key and d.content_hash = p_hash and d.signed_at >= g.updated_at
$$;

revoke all on function public.save_my_signature(text), public.delete_my_signature(), public.sign_sheet(text, text, text),
  public.unsign_sheet(text, text), public.sheet_signature(text, text) from public, anon;
grant execute on function public.save_my_signature(text), public.delete_my_signature(), public.sign_sheet(text, text, text),
  public.unsign_sheet(text, text), public.sheet_signature(text, text) to authenticated;
