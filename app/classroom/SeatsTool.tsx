'use client';
import {useState} from 'react';
import {setCols, type Seats} from '../../lib/classroom';
import {card, lightBtn, MUTED, RED, Stepper, type Tools} from './ui';

/** مخطط الجلوس: اللمس يفتح الطالب، وفي «تعديل الأماكن» يُلمس مقعدان فيتبادلان. */
export function SeatsTool({tools: {t, girls, room, short, today, open}, seats, onChange}: {tools: Tools; seats: Seats; onChange: (s: Seats) => void}) {
  const [edit, setEdit] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const byId = new Map(room.students.map(s => [s.id, s]));
  const absent = new Set(room.absent);

  function swap(a: number, b: number) {
    setPicked(null);
    if (a === b) return;
    const list = [...seats.seats];
    [list[a], list[b]] = [list[b], list[a]];
    onChange({...seats, seats: list});
  }
  function tap(i: number) {
    if (!edit) { const s = byId.get(seats.seats[i] ?? ''); if (s) open(s); return; }
    if (picked === null) setPicked(i); else swap(picked, i);
  }

  return (
    <section style={card(t)}>
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8}}>
        <b style={{fontSize: 18}}>مخطط جلوس الفصل</b>
        <button type="button" onClick={() => { setEdit(!edit); setPicked(null); }} style={lightBtn(t, edit)}>{edit ? 'تم' : 'تعديل الأماكن'}</button>
      </div>
      <p style={{margin: '6px 0 10px', color: MUTED, lineHeight: 1.7}}>
        {edit ? 'المس اسمًا ثم المس المقعد الذي تريد نقله إليه، فيتبادلان المكان.' : `المس اسم ${girls ? 'الطالبة' : 'الطالب'} لإضافة نقطة أو ملاحظة.`}
      </p>
      {edit && (
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 12}}>
          <Stepper t={t} label="الأعمدة" value={seats.cols} min={2} max={8} onChange={n => { setPicked(null); onChange(setCols(seats, n)); }}/>
          <button type="button" onClick={() => onChange({...seats, seats: [...seats.seats, ...Array<null>(seats.cols).fill(null)]})} disabled={seats.seats.length + seats.cols > 200} style={lightBtn(t)}>إضافة صف فارغ</button>
        </div>
      )}
      <div style={{background: t.primaryDark, color: 'white', borderRadius: 10, textAlign: 'center', padding: 6, fontWeight: 700, marginBottom: 10}}>السبورة</div>
      <div style={{display: 'grid', gridTemplateColumns: `repeat(${seats.cols}, minmax(0, 1fr))`, gap: seats.cols > 5 ? 4 : 7}}>
        {seats.seats.map((id, i) => {
          const s = byId.get(id ?? '');
          if (!s && !edit) return <div key={i} aria-hidden="true" style={{minHeight: 58, borderRadius: 12, border: '1.5px dashed #d5dee7'}}/>;
          const out = !!s && absent.has(s.id), n = s ? today(s.id) : 0;
          return (
            <button key={i} type="button" onClick={() => tap(i)} aria-pressed={edit ? picked === i : undefined}
              draggable={edit && !!s} onDragStart={() => setPicked(i)} onDragOver={e => { if (edit) e.preventDefault(); }}
              onDrop={e => { e.preventDefault(); if (picked !== null) swap(picked, i); }}
              aria-label={s ? `${s.full_name}${out ? '، غائب' : ''}${n ? `، نقاط اليوم ${n}` : ''}` : `مقعد فارغ ${i + 1}`}
              style={{position: 'relative', minWidth: 0, minHeight: 58, padding: '6px 3px', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700, lineHeight: 1.35, overflowWrap: 'anywhere',
                fontSize: seats.cols > 6 ? 10 : seats.cols > 4 ? 12 : 13.5,
                background: picked === i ? t.accent : s ? (out ? '#f3f4f6' : t.soft) : 'white', color: out ? '#6b7280' : t.primary,
                border: `1.5px ${s ? 'solid' : 'dashed'} ${picked === i ? t.primary : s ? t.accent : '#b9cbd8'}`}}>
              {s ? short.get(s.id) : 'فارغ'}
              {out && <small style={{display: 'block', color: RED}}>{girls ? 'غائبة' : 'غائب'}</small>}
              {n > 0 && <span style={{position: 'absolute', top: -6, insetInlineEnd: -4, minWidth: 20, height: 20, borderRadius: 999, background: t.primary, color: 'white', fontSize: 12, lineHeight: '20px'}}>{n}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
