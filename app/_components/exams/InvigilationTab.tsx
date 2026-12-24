'use client';
// ٣. الملاحظة: لكل يوم وفترة، ملاحظو كل لجنة. التوزيع التلقائي عادل (الأقل ملاحظة أولًا)،
// ومعلم المادة مفرَّغ في فترة اختبار مادته فلا يُكلَّف بالملاحظة فيها.
import {useMemo, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {formatDay} from '../../../lib/dates';
import {SLOT_NAMES, assignInvigilators, type Need} from '../../../lib/exams';
import {hijri} from '../CoverForms';
import {OfficialHeader} from '../BehaviorForms';
import {btnStyle, cardStyle, cellStyle, inputStyle, tableStyle} from '../PrincipalShell';
import type {TabProps} from './ExamsPage';

const pcell: React.CSSProperties = {border: '1.5px solid #333', padding: '5px 8px', textAlign: 'center', fontSize: 13};
const pth: React.CSSProperties = {...pcell, background: '#e9eef2', fontWeight: 800};

export function InvigilationTab({d, t, girls, school}: TabProps) {
  const [busy, setBusy] = useState(false);
  const [print, setPrint] = useState<'table' | 'letters' | null>(null);
  const [pick, setPick] = useState<Record<string, string>>({});
  const T = girls ? 'المعلمة' : 'المعلم';
  const TT = girls ? 'المعلمات' : 'المعلمين';
  const per = d.term?.invigilators_per_room ?? 1;

  const count = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of d.invig) m.set(i.teacher_id, (m.get(i.teacher_id) ?? 0) + 1);
    return m;
  }, [d.invig]);
  const usedRooms = useMemo(() => d.rooms.filter(r => d.slots.some(x => d.roomsAt(x.day, x.slot).some(y => y.id === r.id))), [d.rooms, d.slots, d.roomsAt]);

  async function auto() {
    const needs: Need[] = d.slots.flatMap(x => d.roomsAt(x.day, x.slot).map(r => ({day: x.day, slot: x.slot, room_id: r.id, busy: d.subjectTeachers(x.day, x.slot)})));
    if (needs.length === 0) { d.setError('لا توجد لجان فيها طلاب لهم اختبارات. أكمل الجدول وتوزيع اللجان أولًا.'); return; }
    const {rows, missing} = assignInvigilators(needs, per, d.teachers, d.invig);
    setBusy(true); d.setError('');
    const {error} = rows.length ? await supabase().from('exam_invigilators').insert(rows.map(r => ({...r, school_id: d.schoolId, term_id: d.termId}))) : {error: null};
    setBusy(false);
    if (error) d.setError(`تعذر التوزيع: ${error.message}`);
    else if (missing > 0) d.setError(`لم يكفِ عدد ${TT}: بقيت ${missing} خانة ملاحظة بلا ${T}. أضف من الإدارة يدويًا أو قلّل عدد الملاحظين في اللجنة.`);
    d.loadTerm();
  }

  async function clearAll() {
    if (!window.confirm('مسح كل توزيع الملاحظة لهذه الفترة؟')) return;
    const {error} = await supabase().from('exam_invigilators').delete().eq('term_id', d.termId);
    if (error) d.setError(`تعذر المسح: ${error.message}`); else d.loadTerm();
  }

  async function add(day: string, slot: number, roomId: string, teacherId: string) {
    if (!teacherId) return;
    const {error} = await supabase().from('exam_invigilators').insert({school_id: d.schoolId, term_id: d.termId, day, slot, room_id: roomId, teacher_id: teacherId});
    if (error) d.setError(`تعذر الإضافة: ${error.message}`); else d.loadTerm();
  }
  async function remove(id: string) {
    const {error} = await supabase().from('exam_invigilators').delete().eq('id', id);
    if (error) d.setError(`تعذر الحذف: ${error.message}`); else d.loadTerm();
  }

  const names = (day: string, slot: number, roomId: string) => d.invig.filter(i => i.day === day && i.slot === slot && i.room_id === roomId).map(i => d.memberName.get(i.teacher_id) ?? '؟');

  if (print) {
    return (
      <section style={cardStyle}>
        <div className="no-print" style={{display: 'flex', gap: 8, marginBottom: 12}}>
          <button type="button" onClick={() => setPrint(null)} style={btnStyle(t)}>رجوع</button>
          <button type="button" onClick={() => window.print()} style={btnStyle(t, true)}>طباعة</button>
        </div>
        {print === 'table' && (
          <div style={{color: 'black', background: 'white'}}>
            <OfficialHeader school={school} eduOffice={d.eduOffice}/>
            <h2 style={{textAlign: 'center', margin: '4px 0 12px'}}>جدول الملاحظة — {d.term?.title}</h2>
            <table style={{width: '100%', borderCollapse: 'collapse'}}>
              <thead><tr><th style={pth}>اليوم والفترة</th>{usedRooms.map(r => <th key={r.id} style={pth}>لجنة {r.number}{r.place ? <><br/><small>{r.place}</small></> : null}</th>)}<th style={pth}>{girls ? 'المفرّغات (معلمات المادة)' : 'المفرّغون (معلمو المادة)'}</th></tr></thead>
              <tbody>{d.slots.map(x => (
                <tr key={`${x.day}|${x.slot}`}>
                  <td style={pcell}><b>{formatDay(x.day).split('،')[0]}</b> {hijri(x.day)}<br/>{SLOT_NAMES[x.slot - 1]} <small>{d.slotTime(x.day, x.slot)}</small></td>
                  {usedRooms.map(r => <td key={r.id} style={pcell}>{names(x.day, x.slot, r.id).join('، ') || '—'}</td>)}
                  <td style={pcell}><small>{[...d.subjectTeachers(x.day, x.slot)].map(id => d.memberName.get(id)).filter(Boolean).join('، ')}</small></td>
                </tr>
              ))}</tbody>
            </table>
            <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 30, textAlign: 'center'}}>
              <div><b>{girls ? 'رئيسة لجنة الاختبارات' : 'رئيس لجنة الاختبارات'}</b><br/>..............................</div>
              <div><b>{girls ? 'مديرة المدرسة' : 'مدير المدرسة'}</b><br/>..............................</div>
            </div>
          </div>
        )}
        {print === 'letters' && d.teachers.filter(x => count.get(x.user_id)).map((x, i) => {
          const mine = d.invig.filter(v => v.teacher_id === x.user_id).sort((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot);
          return (
            <div key={x.user_id} className={i > 0 ? 'page-break' : ''} style={{color: 'black', background: 'white', lineHeight: 2}}>
              <OfficialHeader school={school} eduOffice={d.eduOffice}/>
              <h2 style={{textAlign: 'center', margin: '4px 0'}}>تكليف بالملاحظة</h2>
              <p style={{margin: '6px 0'}}>{girls ? 'المكرمة المعلمة' : 'المكرم المعلم'}: <b>{x.full_name}</b> &nbsp;&nbsp;&nbsp;&nbsp; {girls ? 'وفقها الله' : 'وفقه الله'}</p>
              <p style={{margin: '6px 0'}}>السلام عليكم ورحمة الله وبركاته، نفيدكم بتكليفكم بالملاحظة في {d.term?.title} حسب الجدول التالي، شاكرين تعاونكم:</p>
              <table style={{width: '100%', borderCollapse: 'collapse'}}>
                <thead><tr><th style={pth}>اليوم</th><th style={pth}>التاريخ</th><th style={pth}>الفترة</th><th style={pth}>الوقت</th><th style={pth}>اللجنة</th></tr></thead>
                <tbody>{mine.map(v => {
                  const r = d.roomById.get(v.room_id);
                  return <tr key={v.id}><td style={pcell}>{formatDay(v.day).split('،')[0]}</td><td style={pcell}>{hijri(v.day)}</td><td style={pcell}>{SLOT_NAMES[v.slot - 1]}</td><td style={pcell}>{d.slotTime(v.day, v.slot)}</td><td style={pcell}>{r ? `لجنة ${r.number}${r.place ? ` (${r.place})` : ''}` : ''}</td></tr>;
                })}</tbody>
              </table>
              <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 24}}>
                <span>توقيع {T} بالعلم: ....................</span>
                <span style={{textAlign: 'center'}}><b>{girls ? 'مديرة المدرسة' : 'مدير المدرسة'}</b><br/>..............................</span>
              </div>
            </div>
          );
        })}
      </section>
    );
  }

  return (
    <>
      <section className="no-print" style={cardStyle}>
        <b>توزيع الملاحظة</b>
        <p style={{margin: '6px 0', color: '#4a6072'}}>
          {per} {per === 1 ? (girls ? 'ملاحظة' : 'ملاحظ') : (girls ? 'ملاحظات' : 'ملاحظين')} في كل لجنة (تغييره من «الإعدادات»). {T} المادة مفرَّغ في فترة اختبار مادته حسب «توزيع الفصول والمواد».
        </p>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
          <button type="button" disabled={busy} onClick={auto} style={btnStyle(t, true)}>وزّع تلقائيًا بعدالة</button>
          {d.invig.length > 0 && <button type="button" onClick={() => setPrint('table')} style={btnStyle(t)}>طباعة جدول الملاحظة</button>}
          {d.invig.length > 0 && <button type="button" onClick={() => setPrint('letters')} style={btnStyle(t)}>طباعة تكليف لكل {T}</button>}
          {d.invig.length > 0 && <button type="button" onClick={clearAll} style={{...btnStyle(t), borderColor: '#a12222', color: '#a12222'}}>مسح التوزيع</button>}
        </div>
        {d.slots.length === 0 && <p style={{color: '#a12222'}}>أضف الاختبارات في «جدول الاختبارات» أولًا.</p>}
        {d.slots.length > 0 && d.seats.length === 0 && <p style={{color: '#a12222'}}>وزّع الطلاب على اللجان أولًا.</p>}
      </section>

      {d.slots.map(x => {
        const rooms = d.roomsAt(x.day, x.slot);
        const freed = d.subjectTeachers(x.day, x.slot);
        const takenNow = new Set(d.invig.filter(i => i.day === x.day && i.slot === x.slot).map(i => i.teacher_id));
        const free = d.teachers.filter(m => !takenNow.has(m.user_id) && !freed.has(m.user_id)).sort((a, b) => (count.get(a.user_id) ?? 0) - (count.get(b.user_id) ?? 0));
        return (
          <section key={`${x.day}|${x.slot}`} className="no-print" style={cardStyle}>
            <div style={{fontWeight: 800, color: t.primary}}>{formatDay(x.day)} — {SLOT_NAMES[x.slot - 1]} <small style={{color: '#4a6072'}}>{d.slotTime(x.day, x.slot)}</small></div>
            <small style={{color: '#4a6072'}}>
              {d.sessions.filter(s => s.day === x.day && s.slot === x.slot).map(s => `${s.grade}: ${s.subject_name}`).join(' — ')}
            </small>
            {freed.size > 0 && <div style={{marginTop: 4}}><small>{girls ? 'مفرّغات' : 'مفرّغون'}: {[...freed].map(id => d.memberName.get(id)).filter(Boolean).join('، ')}</small></div>}
            {rooms.length === 0 ? <p style={{margin: '8px 0 0', color: '#4a6072'}}>لا توجد لجان فيها طلاب لهذه الفترة.</p> : (
              <table style={{...tableStyle, marginTop: 8}}>
                <tbody>{rooms.map(r => {
                  const k = `${x.day}|${x.slot}|${r.id}`;
                  const here = d.invig.filter(i => i.day === x.day && i.slot === x.slot && i.room_id === r.id);
                  return (
                    <tr key={r.id}>
                      <td style={{...cellStyle, width: 110}}><b>لجنة {r.number}</b>{r.place ? <><br/><small>{r.place}</small></> : null}</td>
                      <td style={cellStyle}>
                        <span style={{display: 'inline-flex', flexWrap: 'wrap', gap: 6}}>
                          {here.map(i => (
                            <span key={i.id} style={{display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, background: t.soft}}>
                              {d.memberName.get(i.teacher_id) ?? '؟'}
                              <button type="button" aria-label="إزالة" onClick={() => remove(i.id)} style={{border: 0, background: 'none', color: '#a12222', cursor: 'pointer', fontSize: 16}}>×</button>
                            </span>
                          ))}
                          {here.length < per && <small style={{color: '#a12222'}}>ناقص {per - here.length}</small>}
                        </span>
                      </td>
                      <td style={{...cellStyle, width: 300}}>
                        {free.length > 0 && (
                          <span style={{display: 'inline-flex', gap: 6}}>
                            <select aria-label={`إضافة ${T} للجنة ${r.number}`} value={pick[k] ?? ''} onChange={e => setPick(p => ({...p, [k]: e.target.value}))} style={{...inputStyle, minWidth: 180}}>
                              <option value="">إضافة {T}…</option>
                              {free.map(m => <option key={m.user_id} value={m.user_id}>{m.full_name} ({count.get(m.user_id) ?? 0})</option>)}
                            </select>
                            <button type="button" disabled={!pick[k]} onClick={() => add(x.day, x.slot, r.id, pick[k])} style={{...btnStyle(t), minHeight: 36}}>إضافة</button>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}</tbody>
              </table>
            )}
          </section>
        );
      })}

      {d.invig.length > 0 && (
        <section className="no-print" style={cardStyle}>
          <b>عدد مرات الملاحظة لكل {T}</b>
          <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10}}>
            {[...d.teachers].sort((a, b) => (count.get(b.user_id) ?? 0) - (count.get(a.user_id) ?? 0)).map(m => (
              <span key={m.user_id} style={{padding: '6px 10px', borderRadius: 999, background: t.soft, fontSize: 14}}>{m.full_name}: <b>{count.get(m.user_id) ?? 0}</b></span>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
