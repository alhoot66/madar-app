'use client';
import {useCallback, useEffect, useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';
import {appHome} from '../../lib/roles';
import {currentUserId} from '../../lib/session';
import {currentYearTerm, termLabel} from '../../lib/grades';
import {KINDS, TEST_COLUMNS, kindLabel, sumMarks, testError, type TeacherTest, type TestKind} from '../../lib/tests';
import {HomeLink} from '../_components/HomeLink';
import {btnStyle} from '../_components/PrincipalShell';

/** «الاختبارات» للمعلم: إنشاء اختبار جديد، واختباراته السابقة. */
export default function TestsPage() {
  const router = useRouter();
  const {ready, profile, theme: t} = useSchool();
  const [tests, setTests] = useState<TeacherTest[] | null>(null);
  const [filter, setFilter] = useState<TestKind | ''>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const {data, error} = await supabase().from('teacher_tests').select(TEST_COLUMNS).order('updated_at', {ascending: false}).limit(200);
    if (error) { setError(testError(error.message, 'تعذر تحميل اختباراتك. حاول مرة أخرى.')); return; }
    setTests((data ?? []) as TeacherTest[]);
  }, []);
  useEffect(() => { if (ready && profile) load(); }, [ready, profile, load]);

  async function create(row: Partial<TeacherTest> & {kind: TestKind}) {
    if (busy || !profile) return;
    setBusy(true); setError('');
    const db = supabase();
    const now = currentYearTerm();
    const {data, error} = await db.from('teacher_tests')
      .insert({school_year: now.year, term: now.term, ...row, school_id: profile.school_id, teacher_id: await currentUserId(db)})
      .select('id').single();
    if (error) { setBusy(false); setError(testError(error.message, 'تعذر إنشاء الاختبار. حاول مرة أخرى.')); return; }
    router.push(`/tests/edit?id=${data.id}`);
  }

  const copy = (x: TeacherTest) => create({kind: x.kind, subject: x.subject, grade: x.grade, minutes: x.minutes, note: x.note, questions: x.questions});

  async function remove(x: TeacherTest) {
    if (!confirm(`حذف «${kindLabel(x.kind)}${x.subject ? ` — ${x.subject}` : ''}» وكل أسئلته؟ لا يمكن التراجع.`)) return;
    const {error} = await supabase().from('teacher_tests').delete().eq('id', x.id);
    if (error) { setError(testError(error.message, 'تعذر حذف الاختبار. حاول مرة أخرى.')); return; }
    setTests(list => list?.filter(y => y.id !== x.id) ?? null);
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const shown = tests?.filter(x => !filter || x.kind === filter);
  return (
    <main style={{maxWidth: 760, margin: 'auto', padding: 20}}>
      <HomeLink role={profile?.role} theme={t}/>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0, fontSize: 24}}>الاختبارات</h1>
        <p style={{margin: '6px 0 0'}}>اختر من بنك الأسئلة أو اكتب أسئلتك، ثم اطبع</p>
      </div>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}

      <Link href="/tests/forms" style={{display: 'block', marginTop: 16, padding: '14px 16px', background: 'white', borderRadius: 16, color: t.primary, textDecoration: 'none', fontWeight: 700}}>النماذج الجاهزة: تصفح حسب الصف والمادة والفصل، ثم عاين أو اطبع أو انسخ إلى اختبارك</Link>

      <h2 style={{fontSize: 18, margin: '20px 0 10px'}}>اختبار جديد</h2>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10}}>
        {KINDS.map(k => (
          <button key={k.value} type="button" disabled={busy} onClick={() => create({kind: k.value})}
            style={{display: 'grid', gap: 6, justifyItems: 'center', padding: 16, minHeight: 120, background: 'white', border: `1.5px solid ${t.accent}`, borderRadius: 18, color: t.primary, fontFamily: 'inherit', cursor: 'pointer', opacity: busy ? .6 : 1}}>
            <span aria-hidden="true" style={{fontSize: 30, lineHeight: 1}}>{k.icon}</span>
            <b style={{fontSize: 17}}>{k.label}</b>
            <small style={{color: '#4a6072'}}>{k.hint}</small>
          </button>
        ))}
      </div>

      <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '24px 0 10px'}}>
        <h2 style={{fontSize: 18, margin: 0, flex: 1}}>اختباراتي</h2>
        <select aria-label="نوع الاختبار" value={filter} onChange={e => setFilter(e.target.value as TestKind | '')} style={{minHeight: 44, padding: '0 10px', borderRadius: 10, border: '1px solid #b9cbd8', background: 'white', fontFamily: 'inherit', fontSize: 15}}>
          <option value="">كل الأنواع</option>
          {KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
      </div>
      <div style={{display: 'grid', gap: 10}}>
        {!tests && !error && <p>جارٍ التحميل...</p>}
        {shown?.length === 0 && <p style={{color: '#4a6072'}}>لا توجد اختبارات هنا بعد. اختر نوع الاختبار من الأعلى لتبدأ.</p>}
        {shown?.map(x => (
          <div key={x.id} style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '14px 16px', background: 'white', borderRadius: 16}}>
            <Link href={`/tests/edit?id=${x.id}`} style={{flex: 1, minWidth: 200, color: t.primary, textDecoration: 'none', lineHeight: 1.7}}>
              <b>{kindLabel(x.kind)}{x.subject && ` — ${x.subject}`}</b><br/>
              <small style={{color: '#4a6072'}}>{[x.grade, `${termLabel(x.term)} ${x.school_year}هـ`, `الأسئلة: ${x.questions.length}`, `الدرجة: ${sumMarks(x.questions)}`].filter(Boolean).join(' · ')}</small>
            </Link>
            <button type="button" disabled={busy} onClick={() => copy(x)} style={{...btnStyle(t), minHeight: 44}}>نسخ</button>
            <button type="button" onClick={() => remove(x)} style={{...btnStyle(t), minHeight: 44, color: '#a12222', borderColor: '#e3c5c5'}}>حذف</button>
          </div>
        ))}
      </div>
      <p style={{color: '#4a6072', marginTop: 18}}>اختباراتك سرّية: لا تظهر للإدارة ولا لغيرك.</p>
      <Link href={appHome(profile?.role, profile?.schools?.solo)} style={{display: 'block', marginTop: 16, textAlign: 'center', color: t.primary, fontWeight: 700}}>رجوع</Link>
    </main>
  );
}
