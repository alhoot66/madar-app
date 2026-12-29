'use client';
import {LETTERS, TYPES, missing, type Question} from '../../../lib/tests';
import type {Theme} from '../../../lib/theme';
import {btnStyle, cardStyle, inputStyle} from '../PrincipalShell';

const MARKS = [0.25, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20];
const field: React.CSSProperties = {...inputStyle, width: '100%', boxSizing: 'border-box', fontSize: 16};

type Props = {
  theme: Theme; q: Question; index: number; first: boolean; last: boolean;
  onChange: (patch: Partial<Question>) => void; onMove: (by: -1 | 1) => void; onRemove: () => void;
};

/** تحرير سؤال واحد: نصه وخياراته وإجابته ودرجته. */
export function QuestionCard({theme: t, q, index, first, last, onChange, onMove, onRemove}: Props) {
  const lack = missing(q);
  const options = q.options ?? [];
  const small: React.CSSProperties = {...btnStyle(t), minWidth: 44, minHeight: 44};

  function removeOption(i: number) {
    const a = typeof q.answer === 'number' ? q.answer : undefined;
    onChange({options: options.filter((_, j) => j !== i), answer: a === undefined || a === i ? undefined : a > i ? a - 1 : a});
  }

  return (
    <section aria-label={`السؤال ${index}`} style={cardStyle}>
      <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10}}>
        <b style={{flex: 1, minWidth: 130}}>{index}. {TYPES.find(x => x.value === q.type)?.label}</b>
        <label>الدرجة <select value={q.marks} onChange={e => onChange({marks: Number(e.target.value)})} style={{...inputStyle, minHeight: 44}}>{MARKS.map(m => <option key={m} value={m}>{m}</option>)}</select></label>
        <button type="button" aria-label="نقل السؤال إلى أعلى" disabled={first} onClick={() => onMove(-1)} style={{...small, opacity: first ? .4 : 1}}>↑</button>
        <button type="button" aria-label="نقل السؤال إلى أسفل" disabled={last} onClick={() => onMove(1)} style={{...small, opacity: last ? .4 : 1}}>↓</button>
        <button type="button" onClick={onRemove} style={{...small, color: '#a12222', borderColor: '#e3c5c5'}}>حذف</button>
      </div>
      <textarea aria-label="نص السؤال" rows={2} maxLength={2000} value={q.text} onChange={e => onChange({text: e.target.value})}
        placeholder={q.type === 'tf' ? 'اكتب العبارة' : q.type === 'fill' ? 'اكتب الجملة، وضع مكان الفراغ .........' : 'اكتب السؤال'} style={{...field, resize: 'vertical'}}/>

      {q.type === 'mcq' && <div style={{display: 'grid', gap: 8, marginTop: 10}}>
        <small style={{color: '#4a6072'}}>اضغط الدائرة بجانب الإجابة الصحيحة</small>
        {options.map((o, i) => (
          <div key={i} style={{display: 'flex', gap: 8, alignItems: 'center'}}>
            <label style={{display: 'flex', alignItems: 'center', gap: 6, minHeight: 44, minWidth: 48, fontWeight: 700}}>
              <input type="radio" name={`a-${q.id}`} aria-label={`الإجابة الصحيحة ${LETTERS[i]}`} checked={q.answer === i} onChange={() => onChange({answer: i})} style={{width: 20, height: 20}}/>{LETTERS[i]}
            </label>
            <input aria-label={`الخيار ${LETTERS[i]}`} value={o} maxLength={300} onChange={e => onChange({options: options.map((x, j) => j === i ? e.target.value : x)})} style={{...field, flex: 1, width: 0}}/>
            {options.length > 2 && <button type="button" aria-label={`حذف الخيار ${LETTERS[i]}`} onClick={() => removeOption(i)} style={{...small, color: '#a12222', borderColor: '#e3c5c5'}}>✕</button>}
          </div>
        ))}
        {options.length < LETTERS.length && <button type="button" onClick={() => onChange({options: [...options, '']})} style={{...small, justifySelf: 'start'}}>إضافة خيار</button>}
      </div>}

      {q.type === 'tf' && <div style={{display: 'flex', gap: 8, marginTop: 10}}>
        {[true, false].map(v => <button key={String(v)} type="button" aria-pressed={q.answer === v} onClick={() => onChange({answer: v})} style={{...btnStyle(t, q.answer === v), minHeight: 44, minWidth: 90}}>{v ? 'صح ✓' : 'خطأ ✗'}</button>)}
      </div>}

      {(q.type === 'fill' || q.type === 'essay') && <div style={{display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 10, alignItems: 'end'}}>
        <label style={{flex: 1, minWidth: 220}}>الإجابة النموذجية (اختياري)<br/><textarea rows={q.type === 'essay' ? 2 : 1} maxLength={2000} value={typeof q.answer === 'string' ? q.answer : ''} onChange={e => onChange({answer: e.target.value})} style={{...field, resize: 'vertical'}}/></label>
        {q.type === 'essay' && <label>أسطر الإجابة<br/><select value={q.lines ?? 4} onChange={e => onChange({lines: Number(e.target.value)})} style={{...inputStyle, minHeight: 44}}>{[0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15].map(n => <option key={n} value={n}>{n || 'بلا أسطر'}</option>)}</select></label>}
      </div>}
      {lack && <small style={{display: 'block', marginTop: 8, color: '#8a5300', fontWeight: 700}}>{lack}</small>}
    </section>
  );
}
