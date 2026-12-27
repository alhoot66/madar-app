'use client';
import {useEffect, useRef, useState} from 'react';
import {localRead, localWrite, shuffle} from '../../lib/classroom';
import {card, lightBtn, mainBtn, MUTED, type Tools} from './ui';

type Saved = {day: string; done: string[]; last: string | null};

/** اختيار عشوائي: من شارك لا يُعاد اختياره حتى يدور الدور على الجميع. الغائب لا يُختار. */
export function PickerTool({tools: {t, girls, room, store, today, addPoint, open}}: {tools: Tools}) {
  const key = `madar_pick_${store}`;
  const [state, setState] = useState<Saved>(() => {
    const s = localRead<Saved>(key);
    return s?.day === room.day ? s : {day: room.day, done: [], last: null};
  });
  const [flash, setFlash] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const absent = new Set(room.absent), done = new Set(state.done);
  const here = room.students.filter(s => !absent.has(s.id));
  const waiting = here.filter(s => !done.has(s.id));
  const current = room.students.find(s => s.id === (flash ?? state.last));

  function save(s: Saved) { setState(s); localWrite(key, s); }
  function pick() {
    if (!here.length || timer.current) return;
    // انتهى الدور: يبدأ دور جديد، ولا يتكرر آخر من اختير مباشرة.
    const fresh = !waiting.length;
    const pool = fresh ? here.filter(s => s.id !== state.last || here.length === 1) : waiting;
    const chosen = shuffle(pool)[0];
    const finish = () => { setFlash(null); save({day: room.day, done: [...(fresh ? [] : state.done), chosen.id], last: chosen.id}); };
    if (pool.length === 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
    let n = 0;
    timer.current = setInterval(() => {
      if (++n > 11) { clearInterval(timer.current!); timer.current = null; finish(); return; }
      setFlash(pool[Math.floor(Math.random() * pool.length)].id);
    }, 80);
  }

  return (
    <section style={card(t)}>
      <b style={{fontSize: 18}}>اختيار {girls ? 'طالبة عشوائية' : 'طالب عشوائي'}</b>
      <div aria-live={flash ? 'off' : 'polite'} style={{display: 'grid', placeItems: 'center', minHeight: 130, margin: '12px 0', padding: 12, borderRadius: 16, background: t.soft, border: `1.5px solid ${t.accent}`, textAlign: 'center', fontSize: 27, fontWeight: 800, lineHeight: 1.5, opacity: flash ? .55 : 1}}>
        {current?.full_name ?? <span style={{fontSize: 16, fontWeight: 400, color: MUTED}}>اضغط الزر ليظهر اسم من الفصل</span>}
      </div>
      <button type="button" onClick={pick} disabled={!here.length} style={mainBtn(t, !here.length)}>{state.last ? 'اختيار اسم آخر' : 'اختيار اسم'}</button>
      {current && !flash && (
        <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8}}>
          <button type="button" onClick={() => addPoint(current.id)} style={lightBtn(t)}>+ نقطة مشاركة ({today(current.id)})</button>
          <button type="button" onClick={() => open(current)} style={lightBtn(t)}>كتابة ملاحظة</button>
        </div>
      )}
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 12, color: MUTED}}>
        <span>{here.length ? `بقي في هذا الدور ${waiting.length} من ${here.length}` : 'لا يوجد حاضرون في الفصل اليوم'}{room.absent.length ? `، والغائبون (${room.absent.length}) لا يُختارون` : ''}</span>
        {state.done.length > 0 && <button type="button" onClick={() => save({day: room.day, done: [], last: null})} style={{...lightBtn(t), flex: 'none'}}>بدء دور جديد</button>}
      </div>
    </section>
  );
}
