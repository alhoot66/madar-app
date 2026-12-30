'use client';
import {useEffect, useState} from 'react';
import {supabase} from '../../lib/supabase';

// اسم مدير المدرسة من «بيانات المدرسة» (schools.principal_name)، يُكتب تلقائيًا في التقارير المطبوعة.
// الطلب مشترك بين كل المواضع في الصفحة (قد يتكرر الاسم في عشرات الأوراق)، ويُعاد بعد دقيقة أو عند تغيّر الحساب.
type Names = {principal: string; deputy: string};
const NONE: Names = {principal: '', deputy: ''};
let cache: {user: string; at: number; names: Promise<Names>} | null = null;

async function load(): Promise<Names> {
  const db = supabase();
  const {data: {session}} = await db.auth.getSession();
  if (!session) return NONE;
  const user = session.user.id;
  if (cache?.user === user && Date.now() - cache.at < 60_000) return cache.names;
  const names = (async () => {
    const p = await db.from('profiles').select('school_id').eq('user_id', user).maybeSingle();
    if (!p.data?.school_id) return NONE;
    const read = (cols: string) => db.from('schools').select(cols).eq('id', p.data!.school_id).maybeSingle();
    let s = await read('principal_name,deputy_name');
    if (s.error && /deputy_name/.test(s.error.message)) s = await read('principal_name'); // قبل تنفيذ ملف 069
    const row = s.data as {principal_name?: string | null; deputy_name?: string | null} | null;
    return {principal: (row?.principal_name ?? '').trim(), deputy: (row?.deputy_name ?? '').trim()};
  })();
  cache = {user, at: Date.now(), names};
  names.then(n => { if (!n.principal) cache = null; }, () => { cache = null; });
  return names;
}

/** بعد تعديل «بيانات المدرسة» يظهر الاسم الجديد فورًا. */
export function forgetPrincipalName(): void { cache = null; }

export function usePrincipalName(): string { return usePrincipalNameState() ?? ''; }

/** مثلها، لكنها undefined حتى ينتهي التحميل، لمنع الطباعة قبل ظهور الاسم. بعد 8 ثوانٍ بلا رد نكمل دون اسم. */
export function usePrincipalNameState(): string | undefined {
  const [name, setName] = useState<string>();
  useEffect(() => {
    let on = true;
    const done = (n: string) => { if (on) setName(n); };
    const late = setTimeout(() => { if (on) setName(n => n ?? ''); }, 8000);
    load().then(n => done(n.principal), () => done(''));
    return () => { on = false; clearTimeout(late); };
  }, []);
  return name;
}

/** اسم المدير، أو البديل (نقاط للكتابة باليد) إن لم يُسجَّل. */
export function PrincipalName({fallback = ''}: {fallback?: string}) {
  return <>{usePrincipalName() || fallback}</>;
}

/** اسم الوكيل من «بيانات المدرسة»، أو البديل إن لم يُسجَّل. */
export function DeputyName({fallback = ''}: {fallback?: string}) {
  const [name, setName] = useState('');
  useEffect(() => {
    let on = true;
    load().then(n => { if (on) setName(n.deputy); }, () => {});
    return () => { on = false; };
  }, []);
  return <>{name || fallback}</>;
}

/** خانة توقيع المدير: المسمى، ثم الاسم، ثم سطر التوقيع. */
export function PrincipalSign({girls}: {girls: boolean}) {
  const name = usePrincipalName();
  return <><b>{girls ? 'مديرة المدرسة' : 'مدير المدرسة'}</b>{name && <><br/>{name}</>}<br/>..............................</>;
}
