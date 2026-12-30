'use client';
import {useEffect, useState} from 'react';
import {supabase} from '../../lib/supabase';

// اسم مدير المدرسة من «بيانات المدرسة» (schools.principal_name)، يُكتب تلقائيًا في التقارير المطبوعة.
// الطلب مشترك بين كل المواضع في الصفحة (قد يتكرر الاسم في عشرات الأوراق)، ويُعاد بعد دقيقة أو عند تغيّر الحساب.
let cache: {user: string; at: number; name: Promise<string>} | null = null;

async function load(): Promise<string> {
  const db = supabase();
  const {data: {session}} = await db.auth.getSession();
  if (!session) return '';
  const user = session.user.id;
  if (cache?.user === user && Date.now() - cache.at < 60_000) return cache.name;
  const name = (async () => {
    const p = await db.from('profiles').select('school_id').eq('user_id', user).maybeSingle();
    if (!p.data?.school_id) return '';
    const s = await db.from('schools').select('principal_name').eq('id', p.data.school_id).maybeSingle();
    return ((s.data as {principal_name?: string | null} | null)?.principal_name ?? '').trim();
  })();
  cache = {user, at: Date.now(), name};
  name.then(n => { if (!n) cache = null; }, () => { cache = null; });
  return name;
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
    load().then(done, () => done(''));
    return () => { on = false; clearTimeout(late); };
  }, []);
  return name;
}

/** اسم المدير، أو البديل (نقاط للكتابة باليد) إن لم يُسجَّل. */
export function PrincipalName({fallback = ''}: {fallback?: string}) {
  return <>{usePrincipalName() || fallback}</>;
}

/** خانة توقيع المدير: المسمى، ثم الاسم، ثم سطر التوقيع. */
export function PrincipalSign({girls}: {girls: boolean}) {
  const name = usePrincipalName();
  return <><b>{girls ? 'مديرة المدرسة' : 'مدير المدرسة'}</b>{name && <><br/>{name}</>}<br/>..............................</>;
}
