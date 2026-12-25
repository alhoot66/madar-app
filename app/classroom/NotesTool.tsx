'use client';
import {useEffect, useState} from 'react';
import type {Note, Student} from '../../lib/classroom';
import {formatDay} from '../../lib/dates';
import {card, lightBtn, mainBtn, MUTED, RED, type Tools} from './ui';

const QUICK = ['إجابة متميزة', 'لم يحضر الكتاب', 'لم يحل الواجب', 'يحتاج إلى متابعة'];
const QUICK_GIRLS = ['إجابة متميزة', 'لم تحضر الكتاب', 'لم تحل الواجب', 'تحتاج إلى متابعة'];

function NoteRow({n, name, remove}: {n: Note; name?: string; remove: (n: Note) => void}) {
  return (
    <div style={{display: 'flex', alignItems: 'start', gap: 8, padding: '10px 0', borderTop: '1px solid #eef2f6'}}>
      <div style={{flex: 1, minWidth: 0, lineHeight: 1.7, overflowWrap: 'anywhere'}}>
        {name && <b style={{display: 'block'}}>{name}</b>}
        {n.note}
        <small style={{display: 'block', color: MUTED}}>{formatDay(n.day)}</small>
      </div>
      <button type="button" onClick={() => { if (confirm('حذف هذه الملاحظة؟')) remove(n); }} aria-label="حذف الملاحظة" style={{minHeight: 44, padding: '0 10px', border: 0, background: 'none', color: RED, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'}}>حذف</button>
    </div>
  );
}

/** كل ملاحظات الفصل، الأحدث أولًا. */
export function NotesTool({tools: {t, girls, room, open}, remove}: {tools: Tools; remove: (n: Note) => void}) {
  const names = new Map(room.students.map(s => [s.id, s.full_name]));
  return (
    <section style={card(t)}>
      <b style={{fontSize: 18}}>ملاحظات الحصة</b>
      <p style={{margin: '6px 0 10px', color: MUTED, lineHeight: 1.7}}>هذه الملاحظات خاصة بك، ولا تظهر للإدارة ولا لغيرك من {girls ? 'المعلمات' : 'المعلمين'}.</p>
      <select aria-label={girls ? 'اختيار طالبة لكتابة ملاحظة' : 'اختيار طالب لكتابة ملاحظة'} value="" onChange={e => { const s = room.students.find(x => x.id === e.target.value); if (s) open(s); }}
        style={{width: '100%', minHeight: 50, padding: 10, borderRadius: 12, border: `1.5px solid ${t.primary}`, background: 'white', color: t.primary, fontFamily: 'inherit', fontSize: 16, fontWeight: 700}}>
        <option value="">+ ملاحظة جديدة: {girls ? 'اختاري الطالبة' : 'اختر الطالب'}</option>
        {room.students.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
      </select>
      <div style={{marginTop: 10}}>
        {!room.notes.length && <p style={{color: MUTED}}>لا توجد ملاحظات في هذا الفصل بعد.</p>}
        {room.notes.map(n => <NoteRow key={n.id} n={n} name={names.get(n.student_id)} remove={remove}/>)}
      </div>
    </section>
  );
}

/** لوحة الطالب: نقطة وملاحظة دون مغادرة شاشة الفصل. */
export function StudentSheet({tools: {t, girls, room, today, total, addPoint, undoPoint}, student, add, remove, close}: {tools: Tools; student: Student; add: (note: string) => boolean; remove: (n: Note) => void; close: () => void}) {
  const [text, setText] = useState('');
  const mine = room.notes.filter(n => n.student_id === student.id);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [close]);
  const save = (note: string) => { if (note.trim() && add(note.trim())) setText(''); };
  const n = today(student.id);
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="student-title" onClick={e => { if (e.target === e.currentTarget) close(); }}
      style={{position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(15,44,73,0.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center'}}>
      <div style={{background: 'white', width: '100%', maxWidth: 560, boxSizing: 'border-box', borderRadius: '24px 24px 0 0', padding: '18px 18px calc(20px + env(safe-area-inset-bottom))', maxHeight: '88vh', overflow: 'auto'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 10}}>
          <h2 id="student-title" style={{margin: 0, fontSize: 21, lineHeight: 1.5}}>{student.full_name}</h2>
          <button type="button" onClick={close} style={lightBtn(t)}>إغلاق</button>
        </div>
        <div style={{display: 'flex', alignItems: 'center', gap: 8, margin: '12px 0'}}>
          <button type="button" onClick={() => addPoint(student.id)} style={{...mainBtn(t), flex: 1}}>+ نقطة مشاركة</button>
          <button type="button" disabled={!n} onClick={() => undoPoint(student.id)} style={{...lightBtn(t), minHeight: 54, opacity: n ? 1 : .4}}>تراجع</button>
        </div>
        <p aria-live="polite" style={{margin: '0 0 14px', color: MUTED}}>نقاط اليوم <b>{n}</b>، والمجموع <b>{total(student.id)}</b></p>
        <form onSubmit={e => { e.preventDefault(); save(text); }}>
          <label htmlFor="quick-note" style={{fontWeight: 700}}>ملاحظة سريعة</label>
          <div style={{display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0'}}>
            {(girls ? QUICK_GIRLS : QUICK).map(q => <button key={q} type="button" onClick={() => save(q)} style={{...lightBtn(t), fontSize: 14}}>{q}</button>)}
          </div>
          <div style={{display: 'flex', gap: 8}}>
            <input id="quick-note" value={text} maxLength={300} onChange={e => setText(e.target.value)} placeholder="أو اكتب ملاحظتك هنا" style={{flex: 1, minWidth: 0, padding: 12, borderRadius: 12, border: '1.5px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16}}/>
            <button disabled={!text.trim()} style={{...lightBtn(t, true), opacity: text.trim() ? 1 : .5}}>حفظ</button>
          </div>
        </form>
        <div style={{marginTop: 12}}>{mine.map(x => <NoteRow key={x.id} n={x} remove={remove}/>)}</div>
      </div>
    </div>
  );
}
