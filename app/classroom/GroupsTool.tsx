'use client';
import {useState} from 'react';
import {localRead, localWrite, makeGroups} from '../../lib/classroom';
import {ORDINALS} from '../../lib/bell';
import {card, mainBtn, MUTED, Stepper, type Tools} from './ui';

type Saved = {count: number; groups: string[][]};

/** تقسيم الحاضرين إلى مجموعات متساوية قدر الإمكان. آخر تقسيم يبقى على الجهاز. */
export function GroupsTool({tools: {t, girls, room, store}}: {tools: Tools}) {
  const key = `madar_groups_${store}`;
  const [state, setState] = useState<Saved>(() => localRead<Saved>(key) ?? {count: 4, groups: []});
  const byId = new Map(room.students.map(s => [s.id, s.full_name]));
  const absent = new Set(room.absent);
  const here = room.students.filter(s => !absent.has(s.id)).map(s => s.id);
  const save = (s: Saved) => { setState(s); localWrite(key, s); };
  return (
    <section style={card(t)}>
      <b style={{fontSize: 18}}>تكوين مجموعات</b>
      <div style={{margin: '12px 0'}}><Stepper t={t} label="عدد المجموعات" value={state.count} min={2} max={12} onChange={count => save({...state, count})}/></div>
      <button type="button" disabled={here.length < 2} onClick={() => save({count: state.count, groups: makeGroups(here, state.count)})} style={mainBtn(t, here.length < 2)}>{state.groups.length ? 'تقسيم جديد' : 'قسّم الفصل'}</button>
      <p style={{margin: '8px 0 0', color: MUTED}}>{here.length} {girls ? 'حاضرة' : 'حاضر'}{room.absent.length ? `، والغائبون (${room.absent.length}) لا يدخلون في التقسيم` : ''}</p>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10, marginTop: 12}}>
        {state.groups.map((g, i) => (
          <div key={i} style={{background: t.soft, border: `1.5px solid ${t.accent}`, borderRadius: 14, padding: 10}}>
            <b>المجموعة {ORDINALS[i] ?? i + 1}</b>
            <ul style={{margin: '6px 0 0', padding: 0, listStyle: 'none', lineHeight: 1.9, fontSize: 15}}>
              {g.filter(id => byId.has(id)).map(id => <li key={id}>{byId.get(id)}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
