-- 071: «التوقيع والختم»، صورتا توقيع مدير المدرسة وختمها، تظهران عند اسمه على الأوراق التي يطبعها هو.
-- نفّذ هذا الملف في Supabase ← SQL Editor بعد 070. آمن للتكرار، ولا يغيّر أي بيانات موجودة.
--
-- القاعدة (مفروضة هنا لا في الصفحة فقط): الصورتان يقرؤهما ويضيفهما ويحذفهما حساب المدير نفسه فقط.
-- لا الوكيل ولا المرشد ولا المعلم ولا مدرسة أخرى. فلا يستطيع حساب آخر طباعة ورقة عليها التوقيع أو الختم.
-- هذا توقيع داخلي على أوراق المدرسة، وليس توقيعًا رقميًا موثقًا من جهة معتمدة.

create table if not exists public.principal_marks (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('signature', 'stamp')),
  school_id uuid not null references public.schools(id) on delete cascade,
  image text not null check (image like 'data:image/png;base64,%' and char_length(image) <= 1200000),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);

alter table public.principal_marks enable row level security;
revoke all on public.principal_marks from public, anon, authenticated;
grant select on public.principal_marks to authenticated;

-- مدير مدرسة فعلي (المعلم بلا مدرسة دوره admin في مساحته، ولا توقيع له هنا).
create or replace function public.my_principal_school() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.school_id from public.profiles p join public.schools s on s.id = p.school_id
   where p.user_id = (select auth.uid()) and p.active and p.role = 'admin' and not coalesce(s.solo, false)
$$;
revoke all on function public.my_principal_school() from public, anon;
grant execute on function public.my_principal_school() to authenticated;

drop policy if exists principal_marks_own on public.principal_marks;
create policy principal_marks_own on public.principal_marks for select to authenticated
  using (user_id = (select auth.uid()) and school_id = (select public.my_principal_school()));
-- لا سياسات كتابة: الكتابة عبر الدالتين أدناه فقط.

create or replace function public.save_my_mark(p_kind text, p_image text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_school uuid := public.my_principal_school();
begin
  if v_school is null then raise exception 'التوقيع والختم لمدير المدرسة فقط'; end if;
  insert into public.principal_marks (user_id, kind, school_id, image) values (auth.uid(), p_kind, v_school, p_image)
    on conflict (user_id, kind) do update set school_id = excluded.school_id, image = excluded.image, updated_at = now();
end $$;

create or replace function public.delete_my_mark(p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_principal_school() is null then raise exception 'التوقيع والختم لمدير المدرسة فقط'; end if;
  delete from public.principal_marks where user_id = auth.uid() and kind = p_kind;
end $$;

revoke all on function public.save_my_mark(text, text), public.delete_my_mark(text) from public, anon;
grant execute on function public.save_my_mark(text, text), public.delete_my_mark(text) to authenticated;
