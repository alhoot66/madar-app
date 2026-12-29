'use client';
import {Suspense, useEffect, useMemo, useState} from 'react';
import Link from 'next/link';
import {useRouter, useSearchParams} from 'next/navigation';
import {supabase} from '../../../lib/supabase';
import {useSchool} from '../../../lib/useSchool';
import {currentUserId} from '../../../lib/session';
import {currentYearTerm, TERMS, termLabel} from '../../../lib/grades';
import {GRADES, STAGES, stageOf, type StageId} from '../../../lib/curriculum';
import {KINDS, kindLabel, loadForms, questionsForForm, testError, type ReadyForm, type TestKind} from '../../../lib/tests';
import {TestPaper} from '../../_components/tests/TestPaper';
import {HomeLink} from '../../_components/HomeLink';
import {PRINT_CSS, btnStyle, inputStyle} from '../../_components/PrincipalShell';

const select: React.CSSProperties = {...inputStyle, minHeight: 44, width: '100%', boxSizing: 'border-box'};
const uniq = (a: string[]) => [...new Set(a.filter(Boolean))];

export default function Page() {
  return <Suspense fallback={null}><FormsPage/></Suspense>;
}

function FormsPage() {
  const router = useRouter();
  const code = useSearchParams().get('code') ?? '';
  const {ready, profile, theme: t} = useSchool();
  const [forms, setForms] = useState<ReadyForm[] | null>(null);
  const [error, setError] = useState('');
  const [stage, setStage] = useState<StageId | ''>('');
  const [grade, setGrade] = useState('');
  const [subject, setSubject] = useState('');
  const [term, setTerm] = useState<number | ''>('');
  const [kind, setKind] = useState<TestKind | ''>('');
  const [open, setOpen] = useState<ReadyForm | null>(null);
  const [paper, setPaper] = useState<'paper' | 'answers' | null>(null);
  const [questions, setQuestions] = useState<Awaited<ReturnType<typeof questionsForForm>>>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready || !profile) return;
    loadForms(supabase()).then(setForms).catch(e => setError(testError((e as Error).message, 'تعذر تحميل النماذج. حاول مرة أخرى.')));
  }, [ready, profile]);

  useEffect(() => {
    if (!forms || !code) return;
    const form = forms.find(f => f.code === code);
    if (!form) { setError('هذا النموذج غير موجود.'); return; }
    setOpen(form);
    questionsForForm(supabase(), form).then(setQuestions).catch(e => setError(testError((e as Error).message, 'تعذر تحميل أسئلة النموذج.')));
  }, [forms, code]);

  const shown = useMemo(() => (forms ?? []).filter(f =>
    (!stage || stageOf(f.grade) === stage) && (!grade || f.grade === grade) && (!subject || f.subject === subject) && (!term || f.term === term) && (!kind || f.kind === kind)
  ), [forms, stage, grade, subject, term, kind]);

  async function copy(form: ReadyForm) {
    if (busy || !profile) return;
    setBusy(true); setError('');
    try {
      const qs = questions.length && open?.code === form.code ? questions : await questionsForForm(supabase(), form);
      const db = supabase();
      const now = currentYearTerm();
      const {data, error} = await db.from('teacher_tests').insert({
        school_id: profile.school_id, teacher_id: await currentUserId(db), kind: form.kind, subject: form.subject, grade: form.grade,
        school_year: now.year, term: form.term, minutes: form.minutes, note: form.note, questions: qs,
      }).select('id').single();
      if (error) throw new Error(error.message);
      router.push(`/tests/edit?id=${data.id}`);
    } catch (e) {
      setBusy(false);
      setError(testError((e as Error).message, 'تعذر نسخ النموذج إلى اختباراتك.'));
    }
  }

  if (!ready || !profile) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const girls = profile.schools?.school_type === 'girls';

  if (open && paper) {
    const year = currentYearTerm().year;
    const test = {id: open.code, kind: open.kind, subject: open.subject, grade: open.grade, school_year: year, term: open.term, test_day: null, minutes: open.minutes, note: open.note, questions, updated_at: ''};
    return (
      <main style={{maxWidth: 860, margin: 'auto', padding: 16}}>
        <style>{PRINT_CSS}</style>
        <div className="no-print" style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
          <button type="button" onClick={() => setPaper(null)} style={{...btnStyle(t), minHeight: 44}}>رجوع</button>
          <button type="button" aria-pressed={paper === 'paper'} onClick={() => setPaper('paper')} style={{...btnStyle(t, paper === 'paper'), minHeight: 44}}>ورقة الاختبار</button>
          <button type="button" aria-pressed={paper === 'answers'} onClick={() => setPaper('answers')} style={{...btnStyle(t, paper === 'answers'), minHeight: 44}}>نموذج الإجابة</button>
          <button type="button" onClick={() => window.print()} style={{...btnStyle(t, true), minHeight: 44}}>طباعة</button>
        </div>
        <p className="no-print" style={{color: '#8a5300'}}>{open.note}</p>
        <TestPaper test={test} girls={girls} school={profile.schools?.name} teacher="" answers={paper === 'answers'}/>
      </main>
    );
  }

  if (open) return (
    <main style={{maxWidth: 760, margin: 'auto', padding: 20}}>
      <HomeLink role={profile.role} theme={t}/>
      <button type="button" onClick={() => { setOpen(null); router.replace('/tests/forms'); }} style={{...btnStyle(t), minHeight: 44}}>كل النماذج</button>
      <h1 style={{fontSize: 22}}>{open.title}</h1>
      <p style={{color: '#4a6072'}}>{[open.grade, open.subject, termLabel(open.term), kindLabel(open.kind), open.variant && `نموذج ${open.variant}`, `${open.minutes} دقيقة`, `${open.total_marks} درجة`, `${open.items.length} سؤالًا`].filter(Boolean).join(' · ')}</p>
      <p style={{color: '#8a5300'}}>{open.note}</p>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
        <button type="button" onClick={() => setPaper('paper')} style={{...btnStyle(t, true), minHeight: 44}}>معاينة الورقة</button>
        <button type="button" onClick={() => setPaper('answers')} style={{...btnStyle(t), minHeight: 44}}>نموذج الإجابة</button>
        <button type="button" disabled={busy} onClick={() => copy(open)} style={{...btnStyle(t), minHeight: 44}}>نسخ إلى اختباراتي</button>
      </div>
    </main>
  );

  const grades = GRADES.filter(g => !stage || g.stage === stage).map(g => g.name);
  return (
    <main style={{maxWidth: 860, margin: 'auto', padding: 20}}>
      <HomeLink role={profile.role} theme={t}/>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0, fontSize: 24}}>النماذج الجاهزة</h1>
        <p style={{margin: '6px 0 0'}}>لكل صف ومادة وفصل: تشخيصي، وفتري، ونهائي بنموذجين. راجعها قبل الطباعة.</p>
      </div>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, marginTop: 16}}>
        <label>المرحلة<br/><select value={stage} onChange={e => { setStage(e.target.value as StageId | ''); setGrade(''); }} style={select}><option value="">الكل</option>{STAGES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        <label>الصف<br/><select value={grade} onChange={e => setGrade(e.target.value)} style={select}><option value="">الكل</option>{grades.map(g => <option key={g} value={g}>{g}</option>)}</select></label>
        <label>المادة<br/><select value={subject} onChange={e => setSubject(e.target.value)} style={select}><option value="">الكل</option>{uniq((forms ?? []).map(f => f.subject)).sort((a, b) => a.localeCompare(b, 'ar')).map(s => <option key={s} value={s}>{s}</option>)}</select></label>
        <label>الفصل<br/><select value={term} onChange={e => setTerm(e.target.value ? Number(e.target.value) : '')} style={select}><option value="">الكل</option>{TERMS.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
        <label>نوع الاختبار<br/><select value={kind} onChange={e => setKind(e.target.value as TestKind | '')} style={select}><option value="">الكل</option>{KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}</select></label>
      </div>
      <p style={{color: '#4a6072'}}>عدد النماذج: {shown.length}</p>
      {!forms && !error && <p>جارٍ التحميل...</p>}
      <div style={{display: 'grid', gap: 8}}>
        {shown.slice(0, 80).map(f => (
          <Link key={f.code} href={`/tests/forms?code=${encodeURIComponent(f.code)}`} style={{display: 'block', padding: '12px 14px', background: 'white', borderRadius: 14, color: t.primary, textDecoration: 'none'}}>
            <b>{f.title}</b><br/>
            <small style={{color: '#4a6072'}}>{f.minutes} دقيقة · {f.total_marks} درجة · يحتاج مراجعة معلم المادة</small>
          </Link>
        ))}
      </div>
      {shown.length > 80 && <p style={{color: '#4a6072'}}>تظهر أول 80 نموذجًا. ضيّق التصفية لرؤية الباقي.</p>}
      <Link href="/tests" style={{display: 'block', marginTop: 16, textAlign: 'center', color: t.primary, fontWeight: 700}}>رجوع إلى الاختبارات</Link>
    </main>
  );
}
