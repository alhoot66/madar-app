'use client';
import {Suspense, useEffect, useState} from 'react';
import Link from 'next/link';
import {useRouter, useSearchParams} from 'next/navigation';
import {supabase} from '../../../lib/supabase';
import {loadVisibleClasses} from '../../../lib/my-classes';
import {useSchool} from '../../../lib/useSchool';
import {homeFor, isManager} from '../../../lib/roles';

const TARGETS = {
  attendance: {title: 'الحضور والغياب', hint: 'اختر الفصل لرصد حضور اليوم'},
  behavior: {title: 'السلوك والمواظبة', hint: 'اختر الفصل لتسجيل ملاحظة سلوك'},
  report: {title: 'التقارير والطباعة', hint: 'اختر الفصل لعرض تقرير الغياب الشهري وطباعته'},
} as const;
type Target = keyof typeof TARGETS;

/** اختيار الفصل ثم فتح الشاشة المطلوبة: /classes/pick?to=attendance */
export default function PickPage() {
  return <Suspense fallback={null}><Pick/></Suspense>;
}

function Pick() {
  const raw = useSearchParams().get('to') ?? 'attendance';
  const to: Target = raw in TARGETS ? raw as Target : 'attendance';
  const router = useRouter();
  const {ready, profile, theme: t} = useSchool();
  const [classes, setClasses] = useState<{id: string; name: string; stage: string | null}[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ready || !profile) return;
    const manager = isManager(profile.role);
    (async () => {
      const db = supabase();
      const {data: {user}} = await db.auth.getUser();
      const rows = await loadVisibleClasses(db, {schoolId: profile.school_id, manager, teacherId: user?.id});
      if (!manager && rows.length === 1) {
        router.replace(`/classes/${to}?id=${encodeURIComponent(rows[0].id)}`);
        return;
      }
      setClasses(rows);
    })().catch(() => setError('تعذر تحميل الفصول'));
  }, [ready, profile, router, to]);

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const girls = profile?.schools?.school_type === 'girls';
  return (
    <main style={{maxWidth: 620, margin: 'auto', padding: 20}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0, fontSize: 24}}>{TARGETS[to].title}</h1>
        <p style={{margin: '6px 0 0'}}>{TARGETS[to].hint}</p>
      </div>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      <div style={{display: 'grid', gap: 10, marginTop: 18}}>
        {classes?.length === 0 && (profile?.schools?.solo
          ? <p style={{color: '#4a6072'}}>لا توجد فصول بعد. <Link href="/classes" style={{color: t.primary, fontWeight: 700}}>أضف فصلك الأول</Link></p>
          : <p style={{color: '#4a6072'}}>لم تُسند {girls ? 'إليكِ' : 'إليك'} فصول بعد. اطلب من إدارة المدرسة إسناد فصولك.</p>)}
        {classes?.map(c => (
          <Link key={c.id} href={`/classes/${to}?id=${encodeURIComponent(c.id)}`} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 18px', minHeight: 56, boxSizing: 'border-box', background: 'white', borderRadius: 16, color: t.primary, textDecoration: 'none'}}>
            <span><b>{c.name}</b><br/><small style={{color: '#4a6072'}}>{c.stage}</small></span>
            <span aria-hidden="true">‹</span>
          </Link>
        ))}
      </div>
      <Link href={homeFor(profile?.role, profile?.schools?.solo)} style={{display: 'block', marginTop: 24, textAlign: 'center', color: t.primary, fontWeight: 700}}>رجوع</Link>
    </main>
  );
}
