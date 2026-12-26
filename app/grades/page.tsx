'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';
import {appHome} from '../../lib/roles';
import {HomeLink} from '../_components/HomeLink';
import {currentUserId} from '../../lib/session';
import {currentYearTerm, gradeError, loadMyPairs, type Pair, type Progress} from '../../lib/grades';
import {TermPicker} from '../_components/grades/TermPicker';

/** «الدرجات والكشوف» للمعلم: مواده في فصوله، وتقدّم الرصد في كل واحد. */
export default function GradesPage() {
  const {ready, profile, theme: t} = useSchool();
  const [when, setWhen] = useState(currentYearTerm);
  const [pairs, setPairs] = useState<Pair[] | null>(null);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [progress, setProgress] = useState<Map<string, Progress>>(new Map());
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ready || !profile) return;
    (async () => {
      const db = supabase();
      const list = await loadMyPairs(db, await currentUserId(db) ?? '');
      const [c, s] = await Promise.all([
        db.from('classes').select('id,name').in('id', [...new Set(list.map(p => p.classId))]),
        db.from('subjects').select('id,name').in('id', [...new Set(list.map(p => p.subjectId))]),
      ]);
      if (c.error || s.error) throw new Error((c.error ?? s.error)!.message);
      const m = new Map([...(c.data ?? []), ...(s.data ?? [])].map(x => [x.id as string, x.name as string]));
      setNames(m);
      setPairs(list.sort((a, b) => (m.get(a.subjectId) ?? '').localeCompare(m.get(b.subjectId) ?? '', 'ar') || (m.get(a.classId) ?? '').localeCompare(m.get(b.classId) ?? '', 'ar')));
    })().catch(e => setError(gradeError((e as Error).message, 'تعذر تحميل فصولك. حاول مرة أخرى.')));
  }, [ready, profile]);

  useEffect(() => {
    if (!ready || !profile) return;
    let on = true;
    supabase().rpc('grade_progress', {p_year: when.year, p_term: when.term}).then(({data, error}) => {
      if (!on) return;
      if (error) { setError(gradeError(error.message, 'تعذر تحميل تقدّم الرصد.')); return; }
      setError(''); setProgress(new Map(((data ?? []) as Progress[]).map(p => [`${p.class_id}|${p.subject_id}`, p])));
    });
    return () => { on = false; };
  }, [ready, profile, when]);

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const girls = profile?.schools?.school_type === 'girls';
  return (
    <main style={{maxWidth: 620, margin: 'auto', padding: 20}}>
      <HomeLink role={profile?.role} theme={t}/>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0, fontSize: 24}}>الدرجات والكشوف</h1>
        <p style={{margin: '6px 0 0'}}>اختر المادة والفصل لرصد الدرجات أو طباعة الكشف</p>
      </div>
      <div style={{display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 16}}><TermPicker value={when} onChange={setWhen}/></div>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      <div style={{display: 'grid', gap: 10, marginTop: 16}}>
        {!pairs && !error && <p>جارٍ التحميل...</p>}
        {pairs?.length === 0 && <p style={{color: '#4a6072'}}>لم تُسند {girls ? 'إليكِ' : 'إليك'} مواد بعد. اطلب من إدارة المدرسة إسناد فصولك وموادك.</p>}
        {pairs?.map(p => {
          const g = progress.get(`${p.classId}|${p.subjectId}`);
          const status = !g || !g.scores ? 'لم يبدأ الرصد' : g.complete === g.students ? 'اكتمل الرصد' : `اكتمل ${g.complete} من ${g.students}`;
          return (
            <Link key={`${p.classId}|${p.subjectId}`} href={`/grades/sheet?class=${p.classId}&subject=${p.subjectId}&year=${when.year}&term=${when.term}`} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 18px', minHeight: 56, boxSizing: 'border-box', background: 'white', borderRadius: 16, color: t.primary, textDecoration: 'none'}}>
              <span><b>{names.get(p.subjectId)}</b><br/><small style={{color: '#4a6072'}}>{names.get(p.classId)}</small></span>
              <small style={{color: g?.scores && g.complete === g.students ? '#1d6f6b' : '#4a6072', fontWeight: 700}}>{status} ‹</small>
            </Link>
          );
        })}
      </div>
      <Link href={appHome(profile?.role, profile?.schools?.solo)} style={{display: 'block', marginTop: 24, textAlign: 'center', color: t.primary, fontWeight: 700}}>رجوع</Link>
    </main>
  );
}
