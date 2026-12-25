'use client';
import {useState} from 'react';
import {card, lightBtn, MUTED, RED, type Tools} from './ui';

/** نقاط المشاركة: تُحفظ مع كل ضغطة، وملخص اليوم يُحسب منها. */
export function PointsTool({tools: {t, girls, room, today, total, addPoint, undoPoint, open}}: {tools: Tools}) {
  const [top, setTop] = useState(false);
  const absent = new Set(room.absent);
  const list = top ? [...room.students].sort((a, b) => total(b.id) - total(a.id)) : room.students;
  const sum = room.students.reduce((n, s) => n + today(s.id), 0);
  const active = room.students.filter(s => today(s.id) > 0).length;
  const quiet = room.students.filter(s => !today(s.id) && !absent.has(s.id)).length;
  const word = girls ? 'طالبة' : 'طالب';
  return (
    <section style={card(t)}>
      <b style={{fontSize: 18}}>نقاط المشاركة</b>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, margin: '10px 0'}}>
        {[[sum, 'نقاط اليوم'], [active, girls ? 'شاركن اليوم' : 'شاركوا اليوم'], [quiet, girls ? 'لم يشاركن بعد' : 'لم يشاركوا بعد']].map(([n, label]) => (
          <div key={label} style={{background: t.soft, border: `1px solid ${t.accent}`, borderRadius: 12, padding: '8px 4px', textAlign: 'center'}}>
            <b style={{fontSize: 24}}>{n}</b><small style={{display: 'block', color: MUTED}}>{label}</small>
          </div>
        ))}
      </div>
      <div style={{display: 'flex', gap: 8, marginBottom: 6}}>
        <button type="button" aria-pressed={!top} onClick={() => setTop(false)} style={lightBtn(t, !top)}>حسب الاسم</button>
        <button type="button" aria-pressed={top} onClick={() => setTop(true)} style={lightBtn(t, top)}>الأكثر مشاركة</button>
      </div>
      {list.map(s => {
        const n = today(s.id);
        return (
          <div key={s.id} style={{display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', borderTop: '1px solid #eef2f6'}}>
            <button type="button" onClick={() => open(s)} style={{flex: 1, minWidth: 0, textAlign: 'start', background: 'none', border: 0, padding: '4px 0', fontFamily: 'inherit', fontSize: 16, fontWeight: 700, color: t.primary, lineHeight: 1.5, cursor: 'pointer'}}>
              {s.full_name}
              <small style={{display: 'block', fontWeight: 400, color: MUTED}}>المجموع {total(s.id)}{absent.has(s.id) && <span style={{color: RED}}> · {girls ? 'غائبة' : 'غائب'} اليوم</span>}</small>
            </button>
            <button type="button" disabled={!n} onClick={() => undoPoint(s.id)} aria-label={`حذف آخر نقطة اليوم: ${s.full_name}`} style={{...lightBtn(t), width: 44, padding: 0, fontSize: 22, opacity: n ? 1 : .3}}>−</button>
            <b aria-label="نقاط اليوم" style={{minWidth: 22, textAlign: 'center', fontSize: 18}}>{n}</b>
            <button type="button" onClick={() => addPoint(s.id)} aria-label={`نقطة لـ${s.full_name}`} style={{...lightBtn(t, true), width: 52, padding: 0, fontSize: 22}}>+</button>
          </div>
        );
      })}
      <small style={{display: 'block', marginTop: 8, color: MUTED}}>{room.students.length} {word}. كل نقطة تُحفظ وحدها، ولا تحتاج إلى زر حفظ.</small>
    </section>
  );
}
