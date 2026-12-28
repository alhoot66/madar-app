'use client';
import {useEffect, useMemo, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {fetchAll} from '../../../lib/fetch-all';
import {LETTERS, TYPES, kindLabel, pickModel, testError, toQuestion, type BankQuestion, type Question, type QuestionType, type TeacherTest} from '../../../lib/tests';
import type {Theme} from '../../../lib/theme';
import {btnStyle, cardStyle, inputStyle} from '../PrincipalShell';

type Source = 'madar' | 'mine';
const select: React.CSSProperties = {...inputStyle, minHeight: 44, width: '100%', boxSizing: 'border-box'};
const uniq = (a: string[]) => [...new Set(a.filter(Boolean))];

/** بنك الأسئلة: يختار المعلم أسئلة بنفسه، أو يطلب نموذجًا جاهزًا، ثم يضيفها إلى اختباره. */
export function BankPicker({theme: t, test, room, onAdd, onClose}: {theme: Theme; test: TeacherTest; room: number; onAdd: (qs: Question[]) => void; onClose: () => void}) {
  const [source, setSource] = useState<Source>('madar');
  const [data, setData] = useState<Record<Source, BankQuestion[]> | null>(null);
  const [error, setError] = useState('');
  const [subject, setSubject] = useState('');
  const [grade, setGrade] = useState('');
  const [branch, setBranch] = useState('');
  const [units, setUnits] = useState<Set<string>>(new Set()); // فارغ = كل الوحدات
  const [type, setType] = useState<QuestionType | ''>('');
  const [count, setCount] = useState(10);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    let on = true;
    (async () => {
      const db = supabase();
      const [bank, mine] = await Promise.all([
        fetchAll<Omit<BankQuestion, 'key'> & {code: string}>((a, b) => db.from('test_bank').select('code,subject,grade,branch,unit,type,text,options,answer,marks').order('code').range(a, b)),
        db.from('teacher_tests').select('id,kind,subject,grade,questions').neq('id', test.id).order('updated_at', {ascending: false}).limit(200),
      ]);
      if (mine.error) throw new Error(mine.error.message);
      if (!on) return;
      const seen = new Set<string>(); // السؤال المنسوخ بين اختبارين يظهر مرة واحدة
      const own = ((mine.data ?? []) as Pick<TeacherTest, 'id' | 'kind' | 'subject' | 'grade' | 'questions'>[]).flatMap(x => x.questions
        .filter(q => { const k = `${q.type}|${q.text.trim()}`; if (!q.text.trim() || seen.has(k)) return false; seen.add(k); return true; })
        .map(({id, ...q}) => ({...q, key: `${x.id}|${id}`, subject: x.subject, grade: x.grade, branch: '', unit: kindLabel(x.kind)})));
      const madar = bank.map(({code, ...q}) => ({...q, options: q.options ?? undefined, key: code}));
      setData({madar, mine: own});
      // نبدأ بمادة الاختبار وصفّه إن كانا في البنك. «إسلامية» تطابق «الدراسات الإسلامية».
      const word = test.subject.trim();
      if (word) setSubject(uniq(madar.map(q => q.subject)).find(s => s.includes(word) || word.includes(s)) ?? '');
      setGrade(uniq(madar.map(q => q.grade)).find(g => g === test.grade.trim()) ?? '');
    })().catch(e => { if (on) setError(testError((e as Error).message, 'تعذر تحميل بنك الأسئلة. حاول مرة أخرى.')); });
    return () => { on = false; };
  }, [test.id]); // eslint-disable-line react-hooks/exhaustive-deps -- المادة والصف قيمة بداية فقط

  const all = useMemo(() => data?.[source] ?? [], [data, source]);
  const bySubject = all.filter(q => (!subject || q.subject === subject) && (!grade || q.grade === grade));
  const byBranch = bySubject.filter(q => !branch || q.branch === branch);
  const shown = byBranch.filter(q => (!units.size || units.has(q.unit)) && (!type || q.type === type));
  const chosen = all.filter(q => picked.has(q.key));
  const over = chosen.length > room;

  const reset = (s: Source) => { setSource(s); setSubject(''); setGrade(''); setBranch(''); setUnits(new Set()); setType(''); setPicked(new Set()); };
  const toggle = (k: string) => setPicked(p => { const n = new Set(p); if (!n.delete(k)) n.add(k); return n; });
  const pick = (label: string, value: string, options: string[], set: (v: string) => void) => options.length > 0 && (
    <label>{label}<br/><select value={value} onChange={e => set(e.target.value)} style={select}><option value="">الكل</option>{options.map(o => <option key={o} value={o}>{o}</option>)}</select></label>
  );

  return (
    <section aria-label="بنك الأسئلة" style={{...cardStyle, border: `2px solid ${t.primary}`}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
        <h2 style={{margin: 0, fontSize: 18, flex: 1}}>بنك الأسئلة</h2>
        <button type="button" onClick={onClose} style={{...btnStyle(t), minHeight: 44}}>إغلاق</button>
      </div>
      <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, margin: '12px 0'}}>
        <button type="button" aria-pressed={source === 'madar'} onClick={() => reset('madar')} style={{...btnStyle(t, source === 'madar'), minHeight: 44}}>أسئلة مدار</button>
        <button type="button" aria-pressed={source === 'mine'} onClick={() => reset('mine')} style={{...btnStyle(t, source === 'mine'), minHeight: 44}}>أسئلتي السابقة</button>
      </div>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      {!data && !error && <p>جارٍ التحميل...</p>}
      {data && !all.length && <p style={{color: '#4a6072'}}>{source === 'mine' ? 'أسئلتك التي تكتبها في اختباراتك تظهر هنا لتستخدمها مرة أخرى.' : 'لا توجد أسئلة في البنك بعد.'}</p>}
      {data && all.length > 0 && <>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10}}>
          {pick('المادة', subject, uniq(all.map(q => q.subject)), v => { setSubject(v); setBranch(''); setUnits(new Set()); })}
          {pick('الصف', grade, uniq(all.map(q => q.grade)), v => { setGrade(v); setBranch(''); setUnits(new Set()); })}
          {pick('الفرع', branch, uniq(bySubject.map(q => q.branch)), v => { setBranch(v); setUnits(new Set()); })}
          <label>نوع السؤال<br/><select value={type} onChange={e => setType(e.target.value as QuestionType | '')} style={select}><option value="">الكل</option>{TYPES.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
        </div>
        <fieldset style={{border: 0, padding: 0, margin: '14px 0 0'}}>
          <legend style={{fontWeight: 700, marginBottom: 6}}>{source === 'mine' ? 'من أي اختبار؟' : 'الوحدات'} <small style={{fontWeight: 400}}>(اختر واحدة أو أكثر، أو اتركها لتشمل الكل)</small></legend>
          <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
            {uniq(byBranch.map(q => q.unit)).map(u => <button key={u} type="button" aria-pressed={units.has(u)} onClick={() => setUnits(p => { const n = new Set(p); if (!n.delete(u)) n.add(u); return n; })}
              style={{...btnStyle(t, units.has(u)), minHeight: 44, fontWeight: 400}}>{units.has(u) && '✓ '}{u}</button>)}
          </div>
        </fieldset>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', margin: '14px 0', padding: 12, borderRadius: 12, background: 'var(--d-soft)'}}>
          <b>نموذج جاهز:</b>
          <select aria-label="عدد أسئلة النموذج" value={count} onChange={e => setCount(Number(e.target.value))} style={{...inputStyle, minHeight: 44}}>{[5, 10, 15, 20, 25, 30].map(n => <option key={n} value={n}>{n}</option>)}</select>
          <span>سؤالًا</span>
          <button type="button" disabled={!shown.length} onClick={() => setPicked(new Set(pickModel(shown, count).map(q => q.key)))} style={{...btnStyle(t, true), minHeight: 44}}>اختر لي</button>
        </div>
        <p style={{margin: '0 0 8px', color: '#4a6072'}}>عدد الأسئلة: {shown.length}. اضغط السؤال لاختياره. راجع السؤال وإجابته قبل الطباعة.</p>
        <div style={{maxHeight: 460, overflowY: 'auto', display: 'grid', gap: 8}}>
          {shown.map(q => {
            const on = picked.has(q.key);
            return (
              <label key={q.key} style={{display: 'flex', gap: 10, padding: 12, borderRadius: 12, border: `1.5px solid ${on ? t.primary : '#d5dee7'}`, background: on ? t.soft : 'white', cursor: 'pointer', lineHeight: 1.7}}>
                <input type="checkbox" checked={on} onChange={() => toggle(q.key)} style={{width: 20, height: 20, flex: 'none', marginTop: 4}}/>
                <span style={{minWidth: 0, overflowWrap: 'anywhere'}}>
                  <b>{q.text}</b>
                  {q.type === 'mcq' && <span style={{display: 'block'}}>{(q.options ?? []).map((o, i) => o.trim() && <span key={i} style={{display: 'inline-block', marginInlineEnd: 14, fontWeight: q.answer === i ? 700 : 400}}>{LETTERS[i]}) {o}{q.answer === i && ' ✓'}</span>)}</span>}
                  {q.type === 'tf' && typeof q.answer === 'boolean' && <span style={{display: 'block'}}>الإجابة: {q.answer ? 'صح' : 'خطأ'}</span>}
                  {typeof q.answer === 'string' && q.answer && <span style={{display: 'block'}}>الإجابة: {q.answer}</span>}
                  <small style={{color: '#4a6072'}}>{[TYPES.find(x => x.value === q.type)?.label, q.branch, q.unit].filter(Boolean).join(' · ')}</small>
                </span>
              </label>
            );
          })}
        </div>
        {over && <p role="alert" style={{color: '#a12222'}}>الاختبار يتسع لعدد {room} من الأسئلة فقط. ألغِ اختيار بعضها.</p>}
        <button type="button" disabled={!chosen.length || over} onClick={() => onAdd(chosen.map(toQuestion))} style={{...btnStyle(t, true), minHeight: 50, width: '100%', marginTop: 12, fontSize: 16, opacity: !chosen.length || over ? .55 : 1}}>إضافة المختار إلى الاختبار ({chosen.length})</button>
      </>}
    </section>
  );
}
