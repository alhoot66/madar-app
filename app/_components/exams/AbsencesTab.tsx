'use client';
// ٤. غياب الاختبارات: تسجيل غياب الطالب عن اختبار، قبول العذر، وموعد الاختبار البديل وإنجازه.
import {useMemo, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {formatDay} from '../../../lib/dates';
import {SLOT_NAMES} from '../../../lib/exams';
import {Signatures, btnStyle, cardStyle, cellStyle, inputStyle, tableStyle} from '../PrincipalShell';
import {downloadXlsx} from '../../../lib/xlsx';
import {absenceExport} from '../../../lib/exam-export';
import {ExamAbsenceForm} from './ExamForms';
import type {TabProps} from './ExamsPage';
import type {Absence} from './data';

export function AbsencesTab({d, t, girls, school}: TabProps) {
  const [sessionId, setSessionId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [print, setPrint] = useState<Absence | null>(null);
  const [filter, setFilter] = useState<'all' | 'pending'>('all');
  const S = girls ? 'الطالبة' : 'الطالب';

  const sessions = useMemo(() => [...d.sessions].sort((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot || a.grade.localeCompare(b.grade, 'ar')), [d.sessions]);
  const session = d.sessions.find(s => s.id === sessionId);
  const candidates = useMemo(() => session ? d.students.filter(s => s.grade === session.grade && !d.absences.some(a => a.session_id === session.id && a.student_id === s.id)).sort((a, b) => a.class_name.localeCompare(b.class_name, 'ar') || a.full_name.localeCompare(b.full_name, 'ar')) : [], [session, d.students, d.absences]);
  const sessionById = useMemo(() => new Map(d.sessions.map(s => [s.id, s])), [d.sessions]);
  const list = d.absences.filter(a => filter === 'all' || (a.excused && !a.makeup_done));

  async function add() {
    if (!sessionId || !studentId) return;
    setBusy(true); d.setError('');
    const {error} = await supabase().from('exam_absences').insert({school_id: d.schoolId, session_id: sessionId, student_id: studentId, reason: reason.trim() || null});
    setBusy(false);
    if (error) d.setError(`تعذر التسجيل: ${error.message}`); else { setStudentId(''); setReason(''); d.loadTerm(); }
  }
  async function update(a: Absence, patch: Partial<Absence>) {
    const {error} = await supabase().from('exam_absences').update(patch).eq('id', a.id);
    if (error) d.setError(`تعذر الحفظ: ${error.message}`); else d.loadTerm();
  }
  async function remove(a: Absence) {
    if (!window.confirm(`حذف غياب ${d.studentById.get(a.student_id)?.full_name ?? 'هذا الطالب'} عن الاختبار؟`)) return;
    const {error} = await supabase().from('exam_absences').delete().eq('id', a.id);
    if (error) d.setError(`تعذر الحذف: ${error.message}`); else d.loadTerm();
  }

  if (print) {
    const se = sessionById.get(print.session_id);
    const st = d.studentById.get(print.student_id);
    const seat = d.seatByStudent.get(print.student_id);
    const room = seat ? d.roomById.get(seat.room_id) : undefined;
    return (
      <section style={cardStyle}>
        <div className="no-print" style={{display: 'flex', gap: 8, marginBottom: 12}}>
          <button type="button" onClick={() => setPrint(null)} style={btnStyle(t)}>رجوع</button>
          <button type="button" onClick={() => window.print()} style={btnStyle(t, true)}>طباعة</button>
        </div>
        <ExamAbsenceForm school={school} eduOffice={d.eduOffice} term={d.term?.title} girls={girls}
          student={st?.full_name} className={st?.class_name} seat={seat?.seat_no} room={room ? String(room.number) : undefined}
          day={se?.day} slot={se ? SLOT_NAMES[se.slot - 1] : undefined} subject={se?.subject_name} reason={print.reason}/>
      </section>
    );
  }

  return (
    <>
      <section className="no-print" style={cardStyle}>
        <b>تسجيل غياب عن اختبار</b>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10}}>
          <select aria-label="الاختبار" value={sessionId} onChange={e => { setSessionId(e.target.value); setStudentId(''); }} style={{...inputStyle, minWidth: 280}}>
            <option value="">اختر الاختبار</option>
            {sessions.map(s => <option key={s.id} value={s.id}>{formatDay(s.day)} — {SLOT_NAMES[s.slot - 1]} — {s.grade}: {s.subject_name}</option>)}
          </select>
          <select aria-label={S} value={studentId} disabled={!session} onChange={e => setStudentId(e.target.value)} style={{...inputStyle, minWidth: 240}}>
            <option value="">اختر {S}</option>
            {candidates.map(s => <option key={s.id} value={s.id}>{s.full_name} — {s.class_name}{d.seatByStudent.get(s.id) ? ` (${d.seatByStudent.get(s.id)!.seat_no})` : ''}</option>)}
          </select>
          <input aria-label="السبب" placeholder="السبب (اختياري)" value={reason} onChange={e => setReason(e.target.value)} style={{...inputStyle, flex: 1, minWidth: 160}}/>
          <button type="button" disabled={busy || !studentId} onClick={add} style={btnStyle(t, true)}>تسجيل الغياب</button>
        </div>
        {d.sessions.length === 0 && <p style={{color: '#a12222'}}>أضف الاختبارات في «جدول الاختبارات» أولًا.</p>}
      </section>

      <section style={cardStyle}>
        <div className="no-print" style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10}}>
          <b>الغياب ({d.absences.length})</b>
          <div style={{display: 'flex', gap: 8}}>
            <button type="button" onClick={() => setFilter('all')} style={btnStyle(t, filter === 'all')}>الكل</button>
            <button type="button" onClick={() => setFilter('pending')} style={btnStyle(t, filter === 'pending')}>بانتظار الاختبار البديل</button>
            {d.absences.length > 0 && <button type="button" onClick={() => window.print()} style={btnStyle(t)}>طباعة القائمة</button>}
            {d.absences.length > 0 && <button type="button" onClick={() => { const x = absenceExport({school, term: d.term?.title, girls, absences: d.absences, sessions: d.sessions, students: d.students, seats: d.seats, rooms: d.rooms}); downloadXlsx(x.filename, x.rows, x.sheet, x.widths); }} style={btnStyle(t)}>تصدير لنور (Excel)</button>}
          </div>
        </div>
        {list.length === 0 && <p style={{margin: 0, color: '#4a6072'}}>لا يوجد غياب مسجّل.</p>}
        {list.length > 0 && (
          <div style={{overflowX: 'auto'}}>
            <table style={tableStyle}>
              <thead><tr>
                <th style={cellStyle}>{S}</th><th style={cellStyle}>الفصل</th><th style={cellStyle}>رقم الجلوس</th><th style={cellStyle}>الاختبار</th>
                <th style={cellStyle}>السبب</th><th style={cellStyle}>العذر مقبول</th><th style={cellStyle}>موعد الاختبار البديل</th><th style={cellStyle}>تم الاختبار</th><th style={cellStyle} className="no-print"/>
              </tr></thead>
              <tbody>{list.map(a => {
                const se = sessionById.get(a.session_id);
                const st = d.studentById.get(a.student_id);
                return (
                  <tr key={a.id}>
                    <td style={cellStyle}>{st?.full_name}</td>
                    <td style={cellStyle}>{st?.class_name}</td>
                    <td style={cellStyle}>{d.seatByStudent.get(a.student_id)?.seat_no ?? ''}</td>
                    <td style={cellStyle}>{se ? <>{se.subject_name}<br/><small>{formatDay(se.day)}</small></> : ''}</td>
                    <td style={cellStyle}>{a.reason ?? ''}</td>
                    <td style={cellStyle}><input type="checkbox" aria-label="العذر مقبول" checked={a.excused} onChange={e => update(a, {excused: e.target.checked})}/></td>
                    <td style={cellStyle}>{a.excused ? <input type="date" aria-label="موعد الاختبار البديل" value={a.makeup_day ?? ''} onChange={e => update(a, {makeup_day: e.target.value || null})} style={inputStyle}/> : <small>—</small>}</td>
                    <td style={cellStyle}>{a.excused ? <input type="checkbox" aria-label="تم الاختبار البديل" checked={a.makeup_done} onChange={e => update(a, {makeup_done: e.target.checked})}/> : null}</td>
                    <td style={cellStyle} className="no-print">
                      <span style={{display: 'inline-flex', gap: 8}}>
                        <button type="button" onClick={() => setPrint(a)} style={{border: 0, background: 'none', color: t.primary, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline'}}>محضر الغياب</button>
                        <button type="button" onClick={() => remove(a)} style={{border: 0, background: 'none', color: '#a12222', cursor: 'pointer', fontFamily: 'inherit'}}>حذف</button>
                      </span>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
        {list.length > 0 && <Signatures girls={girls} who={['admin']}/>}
      </section>
    </>
  );
}
