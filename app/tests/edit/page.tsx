'use client';
import {Suspense, useEffect, useState} from 'react';
import {useRouter, useSearchParams} from 'next/navigation';
import {supabase} from '../../../lib/supabase';
import {useSchool} from '../../../lib/useSchool';
import {currentUserId} from '../../../lib/session';
import {loadMyPairs} from '../../../lib/grades';
import {GRADES} from '../../../lib/curriculum';
import {KINDS, MAX_QUESTIONS, TEST_COLUMNS, TYPES, kindLabel, missing, newQuestion, sumMarks, testError, type Question, type TeacherTest, type TestKind} from '../../../lib/tests';
import {QuestionCard} from '../../_components/tests/QuestionCard';
import {BankPicker} from '../../_components/tests/BankPicker';
import {TestPaper} from '../../_components/tests/TestPaper';
import {TermPicker} from '../../_components/grades/TermPicker';
import {PRINT_CSS, btnStyle, cardStyle, inputStyle} from '../../_components/PrincipalShell';
import {HomeLink} from '../../_components/HomeLink';

// كتابة اختبار: /tests/edit?id=...
export default function Page() {
  return <Suspense fallback={null}><Editor/></Suspense>;
}

const field: React.CSSProperties = {...inputStyle, width: '100%', boxSizing: 'border-box', minHeight: 44, fontSize: 16};

function Editor() {
  const id = useSearchParams().get('id') ?? '';
  const router = useRouter();
  const {ready, profile, theme: t} = useSchool();
  const [test, setTest] = useState<TeacherTest | null>(null);
  const [saved, setSaved] = useState('');
  const [teacher, setTeacher] = useState('');
  const [known, setKnown] = useState<{subjects: string[]; grades: string[]}>({subjects: [], grades: []});
  const [view, setView] = useState<'edit' | 'paper' | 'answers'>('edit');
  const [bank, setBank] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ready || !profile) return;
    let on = true;
    (async () => {
      const db = supabase();
      const userId = await currentUserId(db) ?? '';
      const [row, me, pairs] = await Promise.all([
        db.from('teacher_tests').select(TEST_COLUMNS).eq('id', id).maybeSingle(),
        db.from('profiles').select('full_name').eq('user_id', userId).maybeSingle(),
        loadMyPairs(db, userId).catch(() => []), // اقتراحات فقط: غيابها لا يوقف الصفحة
      ]);
      if (!on) return;
      if (row.error) { setError(testError(row.error.message, 'تعذر تحميل الاختبار. حدّث الصفحة.')); return; }
      if (!row.data) { setError('هذا الاختبار غير موجود، أو ليس من اختباراتك.'); return; }
      const x = row.data as TeacherTest;
      setTest(x); setSaved(JSON.stringify(x)); setTeacher((me.data?.full_name as string | undefined) ?? '');
      if (!pairs.length) return;
      const [c, s] = await Promise.all([
        db.from('classes').select('name').in('id', [...new Set(pairs.map(p => p.classId))]),
        db.from('subjects').select('name').in('id', [...new Set(pairs.map(p => p.subjectId))]),
      ]);
      if (!on) return;
      // اسم الفصل «الأول المتوسط / أ»: الصف هو ما قبل الشرطة.
      setKnown({
        subjects: [...new Set((s.data ?? []).map(r => r.name as string))],
        grades: [...new Set((c.data ?? []).map(r => (r.name as string).split(' / ')[0].trim()))],
      });
    })().catch(() => { if (on) setError('تعذر تحميل الاختبار. حدّث الصفحة.'); });
    return () => { on = false; };
  }, [ready, profile, id]);

  const dirty = !!test && JSON.stringify(test) !== saved;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = (patch: Partial<TeacherTest>) => setTest(x => x && {...x, ...patch});
  const setQs = (f: (qs: Question[]) => Question[]) => setTest(x => x && {...x, questions: f(x.questions)});

  async function save(): Promise<boolean> {
    if (!test || busy) return false;
    if (!dirty) return true;
    setBusy(true); setError('');
    const sent = JSON.stringify(test);
    const {id: _id, updated_at: _at, ...row} = test;
    const {data, error} = await supabase().from('teacher_tests').update({...row, updated_at: new Date().toISOString()}).eq('id', test.id).select('id');
    setBusy(false);
    if (error || !data?.length) { setError(testError(error?.message ?? '', 'تعذر حفظ الاختبار. حاول مرة أخرى.')); return false; }
    setSaved(sent);
    return true;
  }

  function move(i: number, by: -1 | 1) {
    setQs(qs => { const n = [...qs]; [n[i], n[i + by]] = [n[i + by], n[i]]; return n; });
  }

  if (!ready || !profile) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  if (!test) return <main style={{maxWidth: 760, margin: 'auto', padding: 20}}><HomeLink role={profile.role} theme={t}/>{error ? <p role="alert" style={{color: '#a12222'}}>{error}</p> : <p>جارٍ التحميل...</p>}</main>;

  const girls = profile.schools?.school_type === 'girls';
  const lacking = test.questions.filter(q => missing(q)).length;
  const leave = () => { if (!dirty || confirm('في الاختبار تعديلات ما انحفظت. هل تخرج بدون حفظ؟')) router.push('/tests'); };

  if (view !== 'edit') return (
    <main style={{maxWidth: 860, margin: 'auto', padding: 16}}>
      <style>{PRINT_CSS}</style>
      <div className="no-print" style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center'}}>
        <button type="button" onClick={() => setView('edit')} style={{...btnStyle(t), minHeight: 44}}>رجوع إلى الأسئلة</button>
        <button type="button" aria-pressed={view === 'paper'} onClick={() => setView('paper')} style={{...btnStyle(t, view === 'paper'), minHeight: 44}}>ورقة الاختبار</button>
        <button type="button" aria-pressed={view === 'answers'} onClick={() => setView('answers')} style={{...btnStyle(t, view === 'answers'), minHeight: 44}}>نموذج الإجابة</button>
        <span style={{flex: 1}}/>
        <button type="button" onClick={() => window.print()} style={{...btnStyle(t, true), minHeight: 44, padding: '0 26px'}}>طباعة</button>
      </div>
      {lacking > 0 && <p className="no-print" role="status" style={{color: '#8a5300', fontWeight: 700}}>أسئلة غير مكتملة: {lacking}. ارجع إلى الأسئلة لإكمالها قبل الطباعة.</p>}
      <TestPaper test={test} girls={girls} school={profile.schools?.name} teacher={teacher} answers={view === 'answers'}/>
    </main>
  );

  return (
    <main style={{maxWidth: 760, margin: 'auto', padding: 16}}>
      <HomeLink role={profile.role} theme={t}/>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '16px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12}}>
        <h1 style={{margin: 0, fontSize: 22}}>{kindLabel(test.kind)}</h1>
        <button type="button" onClick={leave} style={btnStyle(t)}>رجوع</button>
      </div>

      <section style={cardStyle}>
        <h2 style={{margin: '0 0 10px', fontSize: 18}}>بيانات الاختبار</h2>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12}}>
          <label>نوع الاختبار<br/><select value={test.kind} onChange={e => set({kind: e.target.value as TestKind})} style={field}>{KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}</select></label>
          <label>المادة<br/><input list="my-subjects" value={test.subject} maxLength={80} onChange={e => set({subject: e.target.value})} style={field}/></label>
          <label>الصف<br/><input list="my-grades" value={test.grade} maxLength={80} onChange={e => set({grade: e.target.value})} style={field}/></label>
          <label>زمن الاختبار<br/><select value={test.minutes ?? ''} onChange={e => set({minutes: Number(e.target.value) || null})} style={field}><option value="">غير محدد</option>{[15, 20, 30, 45, 60, 90, 120, 150, 180].map(m => <option key={m} value={m}>{m} دقيقة</option>)}</select></label>
          <label>تاريخ الاختبار (اختياري)<br/><input type="date" value={test.test_day ?? ''} onChange={e => set({test_day: e.target.value || null})} style={field}/></label>
        </div>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 12}}><TermPicker value={{year: test.school_year, term: test.term}} onChange={v => set({school_year: v.year, term: v.term})}/></div>
        <label style={{display: 'block', marginTop: 12}}>تعليمات أعلى الورقة (اختياري)<br/><textarea rows={2} maxLength={500} value={test.note} onChange={e => set({note: e.target.value})} style={{...field, resize: 'vertical'}}/></label>
        <datalist id="my-subjects">{known.subjects.map(x => <option key={x} value={x}/>)}</datalist>
        <datalist id="my-grades">{[...new Set([...known.grades, ...GRADES.map(g => g.name)])].map(x => <option key={x} value={x}/>)}</datalist>
      </section>

      {bank
        ? <BankPicker theme={t} test={test} room={MAX_QUESTIONS - test.questions.length} onClose={() => setBank(false)} onAdd={qs => { setQs(x => [...x, ...qs]); setBank(false); }}/>
        : <button type="button" onClick={() => setBank(true)} style={{...btnStyle(t, true), width: '100%', minHeight: 56, marginTop: 16, fontSize: 17}}>📚 بنك الأسئلة والنماذج الجاهزة</button>}

      {test.questions.map((q, i) => <QuestionCard key={q.id} theme={t} q={q} index={i + 1} first={i === 0} last={i === test.questions.length - 1}
        onChange={patch => setQs(qs => qs.map(x => x.id === q.id ? {...x, ...patch} : x))} onMove={by => move(i, by)}
        onRemove={() => { if (!q.text.trim() || confirm('حذف هذا السؤال؟')) setQs(qs => qs.filter(x => x.id !== q.id)); }}/>)}

      <section style={cardStyle}>
        <b>اكتب سؤالًا بنفسك</b>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 8, marginTop: 10}}>
          {TYPES.map(x => <button key={x.value} type="button" disabled={test.questions.length >= MAX_QUESTIONS} onClick={() => setQs(qs => [...qs, newQuestion(x.value)])} style={{...btnStyle(t), minHeight: 48}}>+ {x.label}</button>)}
        </div>
        <small style={{display: 'block', marginTop: 10, color: '#4a6072'}}>في الورقة المطبوعة تُجمع أسئلة كل نوع معًا.</small>
      </section>

      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      {!bank && <div style={{position: 'sticky', bottom: 0, zIndex: 2, marginTop: 12, padding: 12, background: 'white', borderRadius: 16, boxShadow: '0 -4px 14px rgba(12,36,33,0.10)', display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center'}}>
        <span role="status" style={{flex: 1, minWidth: 150, color: '#4a6072', fontWeight: 700}}>المجموع: {sumMarks(test.questions)} درجة<br/><small>{dirty ? 'لم يُحفظ بعد' : 'محفوظ'}</small></span>
        <button type="button" onClick={save} disabled={busy || !dirty} style={{...btnStyle(t), minHeight: 48, opacity: busy || !dirty ? .55 : 1}}>{busy ? 'جارٍ الحفظ' : 'حفظ'}</button>
        <button type="button" disabled={busy || !test.questions.length} onClick={async () => { if (await save()) { setView('paper'); window.scrollTo(0, 0); } }} style={{...btnStyle(t, true), minHeight: 48, opacity: busy || !test.questions.length ? .55 : 1}}>معاينة وطباعة</button>
      </div>}
    </main>
  );
}
