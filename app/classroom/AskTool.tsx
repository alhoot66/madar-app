'use client';
import {useEffect, useState} from 'react';
import {supabase} from '../../lib/supabase';
import {isOffline} from '../../lib/offline';
import {localRead, localWrite, shuffle} from '../../lib/classroom';
import {LETTERS, loadBank, sameGrade, sameSubject, testError, type BankQuestion} from '../../lib/tests';
import {gradeOf} from '../../lib/books';
import {usePicker} from './usePicker';
import {card, lightBtn, mainBtn, MUTED, type Tools} from './ui';

type Asked = Pick<BankQuestion, 'text' | 'type' | 'options' | 'answer'>;
const uniq = (a: string[]) => [...new Set(a.filter(Boolean))];

/** «سؤال وطالب»: بضغطة واحدة يظهر سؤال ويُختار من يجيب عنه تلقائيًا من الحاضرين. */
export function AskTool({tools: {t, girls, room, store, addPoint, undoPoint, celebrate}, praise, className, subject}: {tools: Tools; praise: string; className: string; subject: string}) {
  const picker = usePicker(room, store);
  const bankKey = `madar_ask_bank_${store}_${subject}`, askedKey = `madar_ask_done_${store}_${subject}`;
  const [bank, setBank] = useState<BankQuestion[] | null>(() => localRead<BankQuestion[]>(bankKey));
  const [error, setError] = useState('');
  const [own, setOwn] = useState(false);
  const [text, setText] = useState('');
  const [unit, setUnit] = useState('');
  const [question, setQuestion] = useState<Asked | null>(null);
  const [reveal, setReveal] = useState(false);
  const [correct, setCorrect] = useState(false);

  // أسئلة هذه المادة وهذا الصف فقط، ونسخة على الجهاز لتعمل دون اتصال.
  useEffect(() => {
    if (isOffline()) return;
    let on = true;
    loadBank(supabase()).then(({madar, mine}) => {
      if (!on) return;
      const grade = gradeOf(className);
      const list = [...madar, ...mine].filter(q => q.grade && sameGrade(q.grade, grade) && sameSubject(q.subject, subject));
      setBank(list); localWrite(bankKey, list);
    }).catch(e => { if (on) setError(testError((e as Error).message, 'تعذر تحميل بنك الأسئلة. تستطيع كتابة سؤالك.')); });
    return () => { on = false; };
  }, [bankKey, className, subject]);

  const typing = own || !bank?.length;
  const pool = (bank ?? []).filter(q => !unit || q.unit === unit);
  const noOne = !picker.here.length;
  const ready = !noOne && !picker.spinning && (typing ? !!text.trim() : pool.length > 0);

  function another() { setCorrect(false); picker.pick(); }
  function ask() {
    if (typing) setQuestion({type: 'essay', text: text.trim()});
    else {
      // لا يتكرر السؤال حتى تنتهي أسئلة الوحدة المختارة.
      const asked = new Set(localRead<string[]>(askedKey) ?? []);
      let left = pool.filter(q => !asked.has(q.key));
      if (!left.length) { pool.forEach(q => asked.delete(q.key)); left = pool; }
      const next = shuffle(left)[0];
      localWrite(askedKey, [...asked, next.key]);
      setQuestion(next);
    }
    setReveal(false); another();
  }

  const who = picker.current;
  const answer = question?.type === 'tf' && typeof question.answer === 'boolean' ? (question.answer ? 'صح' : 'خطأ')
    : question?.type === 'mcq' && typeof question.answer === 'number' ? question.options?.[question.answer] ?? ''
    : typeof question?.answer === 'string' ? question.answer : '';
  const field: React.CSSProperties = {width: '100%', boxSizing: 'border-box', minHeight: 46, padding: '8px 10px', borderRadius: 12, border: '1.5px solid #d5dee7', background: 'white', color: '#0b2c3d', fontFamily: 'inherit', fontSize: 16};

  return (
    <section style={card(t)}>
      <b style={{fontSize: 18}}>سؤال {girls ? 'وطالبة' : 'وطالب'}</b>
      {bank === null && !error && !isOffline() && <p style={{color: MUTED}}>جارٍ تحميل الأسئلة...</p>}
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      {!!bank?.length && (
        <div style={{display: 'flex', gap: 8, margin: '10px 0'}}>
          <button type="button" aria-pressed={!own} onClick={() => setOwn(false)} style={lightBtn(t, !own)}>من بنك الأسئلة</button>
          <button type="button" aria-pressed={own} onClick={() => setOwn(true)} style={lightBtn(t, own)}>أكتب سؤالي</button>
        </div>
      )}
      {bank?.length === 0 && <p style={{color: MUTED, margin: '8px 0'}}>لا توجد أسئلة في البنك لهذه المادة وهذا الصف بعد. {girls ? 'اكتبي سؤالك' : 'اكتب سؤالك'} هنا.</p>}
      {typing
        ? <label style={{display: 'block', margin: '8px 0'}}>نص السؤال<textarea value={text} maxLength={500} rows={2} onChange={e => setText(e.target.value)} style={{...field, display: 'block', marginTop: 4, resize: 'vertical'}}/></label>
        : <label style={{display: 'block', margin: '8px 0'}}>الوحدة<select value={unit} onChange={e => setUnit(e.target.value)} style={{...field, display: 'block', marginTop: 4}}>
            <option value="">كل الوحدات ({bank!.length} سؤالًا)</option>
            {uniq(bank!.map(q => q.unit)).map(u => <option key={u} value={u}>{u}</option>)}
          </select></label>}
      <button type="button" onClick={ask} disabled={!ready} style={mainBtn(t, !ready)}>{question ? 'سؤال جديد' : 'اعرض السؤال'} {girls ? 'واختر طالبة' : 'واختر طالبًا'}</button>
      {noOne && <p style={{color: MUTED}}>لا يوجد حاضرون في الفصل اليوم</p>}

      {question && <>
        <div style={{marginTop: 14, padding: 16, borderRadius: 16, background: t.soft, border: `1.5px solid ${t.accent}`, overflowWrap: 'anywhere'}}>
          <p style={{margin: 0, fontSize: 23, fontWeight: 800, lineHeight: 1.7, whiteSpace: 'pre-wrap'}}>{question.text}</p>
          {question.type === 'tf' && <p style={{margin: '8px 0 0', fontSize: 19}}>صح أم خطأ؟</p>}
          {question.type === 'mcq' && (
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8, marginTop: 12}}>
              {(question.options ?? []).map((o, i) => o.trim() && (
                <div key={i} style={{padding: '10px 12px', borderRadius: 12, background: 'white', fontSize: 19, lineHeight: 1.6, border: `2px solid ${reveal && question.answer === i ? '#1c7a43' : '#d5dee7'}`, fontWeight: reveal && question.answer === i ? 800 : 400}}>{LETTERS[i]}) {o}{reveal && question.answer === i && ' ✓'}</div>
              ))}
            </div>
          )}
          {reveal && answer && <p style={{margin: '12px 0 0', fontSize: 19, fontWeight: 700, color: '#1c7a43'}}>الإجابة: {answer}</p>}
        </div>
        <div aria-live={picker.spinning ? 'off' : 'polite'} style={{margin: '12px 0', textAlign: 'center', lineHeight: 1.5, opacity: picker.spinning ? .55 : 1}}>
          <span style={{color: MUTED}}>{girls ? 'تجيب' : 'يجيب'}</span>
          <b style={{display: 'block', fontSize: 28}}>{who?.full_name}</b>
        </div>
        {who && !picker.spinning && (
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8}}>
            {correct
              ? <button type="button" onClick={() => { undoPoint(who.id); setCorrect(false); }} style={lightBtn(t)}>سُجّلت النقطة ✓ (تراجع)</button>
              : <button type="button" onClick={() => { addPoint(who.id); setCorrect(true); celebrate(praise, [who.full_name]); }} style={lightBtn(t, true)}>إجابة صحيحة + نقطة</button>}
            {!correct && <button type="button" onClick={another} style={lightBtn(t)}>{girls ? 'طالبة أخرى' : 'طالب آخر'} لنفس السؤال</button>}
            {answer && !reveal && <button type="button" onClick={() => setReveal(true)} style={lightBtn(t)}>إظهار الإجابة</button>}
          </div>
        )}
        <small style={{display: 'block', marginTop: 12, color: MUTED}}>بقي في هذا الدور {picker.waiting.length} من {picker.here.length}{room.absent.length ? `، والغائبون (${room.absent.length}) لا يُختارون` : ''}</small>
      </>}
    </section>
  );
}
