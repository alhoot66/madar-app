'use client';
// ١. جدول الاختبارات: لكل يوم وفترة، مادة كل صف ووقتها. يُطبع جدولًا واحدًا للمدرسة، ويُنسخ نصًّا لأولياء الأمور.
import {useMemo, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {formatDay} from '../../../lib/dates';
import {SLOT_NAMES} from '../../../lib/exams';
import {hijri} from '../CoverForms';
import {OfficialHeader} from '../BehaviorForms';
import {PrincipalSign} from '../PrincipalName';
import {btnStyle, cardStyle, cellStyle, inputStyle, tableStyle} from '../PrincipalShell';
import type {TabProps} from './ExamsPage';
import type {Session} from './data';

const pcell: React.CSSProperties = {border: '1.5px solid #333', padding: '6px 8px', textAlign: 'center'};

export function ScheduleTab({d, t, girls, school}: TabProps) {
  const [day, setDay] = useState('');
  const [slot, setSlot] = useState(1);
  const [picked, setPicked] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [start, setStart] = useState('07:30');
  const [end, setEnd] = useState('09:00');
  const [busy, setBusy] = useState(false);
  const [print, setPrint] = useState<false | 'all' | string>(false);
  const [copied, setCopied] = useState('');

  const days = useMemo(() => [...new Set(d.sessions.map(s => s.day))].sort(), [d.sessions]);
  const usedGrades = useMemo(() => d.grades.filter(g => d.sessions.some(s => s.grade === g)), [d.grades, d.sessions]);

  async function add() {
    if (!day || picked.length === 0 || !subject.trim()) { d.setError('اختر اليوم والصف واكتب المادة'); return; }
    setBusy(true); d.setError('');
    const sub = d.subjects.find(s => s.name.trim() === subject.trim());
    const rows = picked.map(g => ({school_id: d.schoolId, term_id: d.termId, day, slot, grade: g, subject_id: sub?.id ?? null, subject_name: subject.trim(), start_time: start || null, end_time: end || null}));
    const {error} = await supabase().from('exam_sessions').upsert(rows, {onConflict: 'term_id,day,slot,grade'});
    setBusy(false);
    if (error) d.setError(`تعذر الحفظ: ${error.message}`); else { setSubject(''); d.loadTerm(); }
  }

  async function remove(s: Session) {
    if (!window.confirm(`حذف اختبار «${s.subject_name}» لـ${s.grade} يوم ${formatDay(s.day)}؟`)) return;
    const {error} = await supabase().from('exam_sessions').delete().eq('id', s.id);
    if (error) d.setError(`تعذر الحذف: ${error.message}`); else d.loadTerm();
  }

  function textFor(g: string) {
    const list = d.sessions.filter(s => s.grade === g).sort((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot);
    return [`جدول اختبارات ${g} — ${d.term?.title ?? ''}`, school ?? '', '',
      ...list.map(s => `${formatDay(s.day)} (${hijri(s.day)}): ${s.subject_name}${s.start_time ? ` من ${s.start_time}${s.end_time ? ` إلى ${s.end_time}` : ''}` : ''}`)].join('\n');
  }
  async function copy(g: string) {
    try { await navigator.clipboard.writeText(textFor(g)); setCopied(g); setTimeout(() => setCopied(''), 2000); } catch { d.setError('تعذر النسخ'); }
  }

  if (print) {
    return (
      <section style={cardStyle}>
        <div className="no-print" style={{display: 'flex', gap: 8, marginBottom: 12}}>
          <button type="button" onClick={() => setPrint(false)} style={btnStyle(t)}>رجوع</button>
          <button type="button" onClick={() => window.print()} style={btnStyle(t, true)}>طباعة</button>
        </div>
        <div style={{color: 'black', background: 'white'}}>
          <OfficialHeader school={school} eduOffice={d.eduOffice}/>
          {print === 'all' ? <>
          <h2 style={{textAlign: 'center', margin: '4px 0 12px'}}>جدول {d.term?.title}</h2>
          <table style={{width: '100%', borderCollapse: 'collapse', fontSize: 14}}>
            <thead><tr>
              <th style={{...pcell, background: '#e9eef2'}}>اليوم</th><th style={{...pcell, background: '#e9eef2'}}>التاريخ</th><th style={{...pcell, background: '#e9eef2'}}>الفترة</th>
              {usedGrades.map(g => <th key={g} style={{...pcell, background: '#e9eef2'}}>{g}</th>)}
            </tr></thead>
            <tbody>{d.slots.map(x => (
              <tr key={`${x.day}|${x.slot}`}>
                <td style={pcell}><b>{formatDay(x.day).split('،')[0]}</b></td>
                <td style={pcell}>{hijri(x.day)}</td>
                <td style={pcell}>{SLOT_NAMES[x.slot - 1]}<br/><small>{d.slotTime(x.day, x.slot)}</small></td>
                {usedGrades.map(g => <td key={g} style={pcell}>{d.sessions.find(s => s.day === x.day && s.slot === x.slot && s.grade === g)?.subject_name ?? '—'}</td>)}
              </tr>
            ))}</tbody>
          </table>
          </> : <>
          <h2 style={{textAlign: 'center', margin: '4px 0 12px'}}>جدول اختبارات {print}</h2>
          <div style={{textAlign: 'center', marginBottom: 10}}>{d.term?.title}</div>
          <table style={{width: '100%', borderCollapse: 'collapse', fontSize: 14}}>
            <thead><tr>
              <th style={{...pcell, background: '#e9eef2'}}>اليوم</th><th style={{...pcell, background: '#e9eef2'}}>التاريخ</th><th style={{...pcell, background: '#e9eef2'}}>الفترة</th>
              <th style={{...pcell, background: '#e9eef2'}}>المادة</th><th style={{...pcell, background: '#e9eef2'}}>الوقت</th>
            </tr></thead>
            <tbody>{d.sessions.filter(s => s.grade === print).sort((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot).map(s => (
              <tr key={s.id}>
                <td style={pcell}><b>{formatDay(s.day).split('،')[0]}</b></td>
                <td style={pcell}>{hijri(s.day)}</td>
                <td style={pcell}>{SLOT_NAMES[s.slot - 1]}</td>
                <td style={pcell}>{s.subject_name}</td>
                <td style={pcell}>{s.start_time ?? ''}{s.end_time ? ` - ${s.end_time}` : ''}</td>
              </tr>
            ))}</tbody>
          </table>
          </>}
          <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 30, textAlign: 'center'}}>
            <div><b>{girls ? 'رئيسة لجنة الاختبارات' : 'رئيس لجنة الاختبارات'}</b><br/>..............................</div>
            <div><PrincipalSign girls={girls}/></div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="no-print" style={cardStyle}>
        <b>إضافة اختبار</b>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 10}}>
          <label>اليوم: <input type="date" value={day} onChange={e => setDay(e.target.value)} style={inputStyle}/></label>
          <label>الفترة: <select value={slot} onChange={e => setSlot(Number(e.target.value))} style={inputStyle}>{SLOT_NAMES.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select></label>
          <label>المادة: <input list="exam-subjects" value={subject} onChange={e => setSubject(e.target.value)} placeholder="اختر أو اكتب" style={{...inputStyle, minWidth: 180}}/></label>
          <datalist id="exam-subjects">{d.subjects.map(s => <option key={s.id} value={s.name}/>)}</datalist>
          <label>من: <input type="time" value={start} onChange={e => setStart(e.target.value)} style={inputStyle}/></label>
          <label>إلى: <input type="time" value={end} onChange={e => setEnd(e.target.value)} style={inputStyle}/></label>
        </div>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, margin: '12px 0'}}>
          <span>الصفوف:</span>
          {d.grades.length === 0 && <small style={{color: '#a12222'}}>لا توجد فصول. أضف الفصول أولًا.</small>}
          {d.grades.map(g => (
            <label key={g} style={{padding: '6px 10px', borderRadius: 999, background: picked.includes(g) ? t.primary : t.soft, color: picked.includes(g) ? 'white' : 'inherit', cursor: 'pointer'}}>
              <input type="checkbox" checked={picked.includes(g)} onChange={e => setPicked(p => e.target.checked ? [...p, g] : p.filter(x => x !== g))} style={{display: 'none'}}/>{g}
            </label>
          ))}
        </div>
        <button type="button" disabled={busy} onClick={add} style={btnStyle(t, true)}>إضافة إلى الجدول</button>
        <small style={{color: '#4a6072', marginInlineStart: 10}}>اختر أكثر من صف إن كان الاختبار نفسه لهم في الوقت نفسه.</small>
      </section>

      <section style={cardStyle}>
        <div className="no-print" style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10}}>
          <b>الجدول ({d.sessions.length} اختبار)</b>
          {d.sessions.length > 0 && <button type="button" onClick={() => setPrint('all')} style={btnStyle(t, true)}>طباعة الجدول</button>}
        </div>
        {d.sessions.length === 0 && <p style={{margin: 0, color: '#4a6072'}}>لم يُضف أي اختبار بعد.</p>}
        {days.map(dy => (
          <div key={dy} style={{marginBottom: 14}}>
            <div style={{fontWeight: 800, color: t.primary}}>{formatDay(dy)} — {hijri(dy)}</div>
            <table style={tableStyle}>
              <tbody>{d.sessions.filter(s => s.day === dy).sort((a, b) => a.slot - b.slot || a.grade.localeCompare(b.grade, 'ar')).map(s => (
                <tr key={s.id}>
                  <td style={cellStyle}>{SLOT_NAMES[s.slot - 1]}</td>
                  <td style={cellStyle}>{s.grade}</td>
                  <td style={cellStyle}><b>{s.subject_name}</b></td>
                  <td style={cellStyle}>{s.start_time ?? ''}{s.end_time ? ` - ${s.end_time}` : ''}</td>
                  <td style={cellStyle}><button type="button" onClick={() => remove(s)} style={{border: 0, background: 'none', color: '#a12222', cursor: 'pointer', fontFamily: 'inherit'}}>حذف</button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ))}
      </section>

      {usedGrades.length > 0 && (
        <section className="no-print" style={cardStyle}>
          <b>إرسال الجدول لأولياء الأمور</b> <small style={{color: '#4a6072'}}>(ينسخ جدول الصف نصًّا لتلصقه في واتساب)</small>
          <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10}}>
            {usedGrades.map(g => <span key={g} style={{display: 'inline-flex', gap: 6}}>
              <button type="button" onClick={() => setPrint(g)} style={btnStyle(t)}>طباعة جدول {g}</button>
              <button type="button" onClick={() => copy(g)} style={btnStyle(t)}>{copied === g ? 'تم النسخ ✓' : `نسخ جدول ${g}`}</button>
            </span>)}
          </div>
        </section>
      )}
    </>
  );
}
