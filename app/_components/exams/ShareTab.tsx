'use client';
// ٦. مشاركة جدول الاختبارات ورقم الجلوس مع ولي الأمر: بطاقة طالب واحد، رسالة واتساب، وطباعة جدول كل صف.
import {useMemo, useState} from 'react';
import {downloadXlsx} from '../../../lib/xlsx';
import {absenceExport, seatingExport} from '../../../lib/exam-export';
import {buildParentSlip, parentExamMessage} from '../../../lib/exam-parent';
import {waLink} from '../../../lib/messages';
import {normalizePhone, showPhone} from '../../../lib/phone';
import {btnStyle, cardStyle, inputStyle} from '../PrincipalShell';
import {OfficialHeader} from '../BehaviorForms';
import {PrincipalSign} from '../PrincipalName';
import {formatDay} from '../../../lib/dates';
import {SLOT_NAMES} from '../../../lib/exams';
import {hijri} from '../CoverForms';
import type {TabProps} from './ExamsPage';
import {ParentSlipView} from './ParentSlip';

const pcell: React.CSSProperties = {border: '1.5px solid #333', padding: '6px 8px', textAlign: 'center'};

type PrintView = {kind: 'slip'; studentId: string} | {kind: 'grade'; grade: string} | {kind: 'grade-slips'; grade: string};

export function ShareTab({d, t, girls, school}: TabProps) {
  const [q, setQ] = useState('');
  const [studentId, setStudentId] = useState('');
  const [grade, setGrade] = useState('');
  const [print, setPrint] = useState<PrintView | null>(null);
  const [copied, setCopied] = useState('');
  const S = girls ? 'الطالبة' : 'الطالب';
  const SS = girls ? 'الطالبات' : 'الطلاب';

  const usedGrades = useMemo(() => d.grades.filter(g => d.sessions.some(s => s.grade === g)), [d.grades, d.sessions]);
  const students = useMemo(() => [...d.students].sort((a, b) => a.class_name.localeCompare(b.class_name, 'ar') || a.full_name.localeCompare(b.full_name, 'ar')), [d.students]);
  const filtered = useMemo(() => {
    const s = q.trim();
    return students.filter(st => (!grade || st.grade === grade) && (!s || st.full_name.includes(s) || st.class_name.includes(s) || String(d.seatByStudent.get(st.id)?.seat_no ?? '') === s)).slice(0, 40);
  }, [students, q, grade, d.seatByStudent]);

  const slipOf = (id: string) => {
    const st = d.studentById.get(id);
    if (!st) return null;
    const seat = d.seatByStudent.get(st.id);
    const room = seat ? d.roomById.get(seat.room_id) : undefined;
    return buildParentSlip({school, term: d.term?.title, student: st, sessions: d.sessions, seat, room});
  };

  const selected = studentId ? slipOf(studentId) : null;
  const selectedStudent = studentId ? d.studentById.get(studentId) : undefined;
  const phone = selectedStudent?.guardian_phone ? (normalizePhone(selectedStudent.guardian_phone) ?? selectedStudent.guardian_phone) : null;

  function exportAbsences() {
    const x = absenceExport({school, term: d.term?.title, girls, absences: d.absences, sessions: d.sessions, students: d.students, seats: d.seats, rooms: d.rooms});
    downloadXlsx(x.filename, x.rows, x.sheet, x.widths);
  }
  function exportSeats() {
    const x = seatingExport({school, term: d.term?.title, girls, seats: d.seats, rooms: d.rooms, students: d.students});
    downloadXlsx(x.filename, x.rows, x.sheet, x.widths);
  }
  async function copy(text: string, key: string) {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(''), 2000); } catch { d.setError('تعذر النسخ'); }
  }

  if (print) {
    return (
      <section style={cardStyle}>
        <div className="no-print" style={{display: 'flex', gap: 8, marginBottom: 12}}>
          <button type="button" onClick={() => setPrint(null)} style={btnStyle(t)}>رجوع</button>
          <button type="button" onClick={() => window.print()} style={btnStyle(t, true)}>طباعة</button>
        </div>
        {print.kind === 'slip' && (() => { const slip = slipOf(print.studentId); return slip ? <ParentSlipView slip={slip} girls={girls} eduOffice={d.eduOffice}/> : <p>تعذر عرض البطاقة.</p>; })()}
        {print.kind === 'grade-slips' && students.filter(st => st.grade === print.grade).map((st, i) => {
          const slip = slipOf(st.id);
          return slip ? <div key={st.id} className={i > 0 ? 'page-break' : ''}><ParentSlipView slip={slip} girls={girls} eduOffice={d.eduOffice}/></div> : null;
        })}
        {print.kind === 'grade' && (
          <div style={{color: 'black', background: 'white'}}>
            <OfficialHeader school={school} eduOffice={d.eduOffice}/>
            <h2 style={{textAlign: 'center', margin: '4px 0 12px'}}>جدول اختبارات {print.grade}</h2>
            <div style={{textAlign: 'center', marginBottom: 10}}>{d.term?.title}</div>
            <table style={{width: '100%', borderCollapse: 'collapse', fontSize: 14}}>
              <thead><tr>
                <th style={{...pcell, background: '#e9eef2'}}>اليوم</th>
                <th style={{...pcell, background: '#e9eef2'}}>التاريخ الهجري</th>
                <th style={{...pcell, background: '#e9eef2'}}>الفترة</th>
                <th style={{...pcell, background: '#e9eef2'}}>المادة</th>
                <th style={{...pcell, background: '#e9eef2'}}>الوقت</th>
              </tr></thead>
              <tbody>{d.sessions.filter(s => s.grade === print.grade).sort((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot).map(s => (
                <tr key={s.id}>
                  <td style={pcell}>{formatDay(s.day)}</td>
                  <td style={pcell}>{hijri(s.day)}</td>
                  <td style={pcell}>{SLOT_NAMES[s.slot - 1]}</td>
                  <td style={pcell}><b>{s.subject_name}</b></td>
                  <td style={pcell}>{s.start_time ?? ''}{s.end_time ? ` - ${s.end_time}` : ''}</td>
                </tr>
              ))}</tbody>
            </table>
            <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 30, textAlign: 'center'}}>
              <div><b>{girls ? 'رئيسة لجنة الاختبارات' : 'رئيس لجنة الاختبارات'}</b><br/>..............................</div>
              <div><PrincipalSign girls={girls}/></div>
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <>
      <section className="no-print" style={cardStyle}>
        <b>تصدير لنور (Excel)</b>
        <p style={{margin: '6px 0', color: '#4a6072'}}>ملف xlsx بعناوين عربية وورقة من اليمين لليسار، يُفتح مباشرة في Excel. رقم الهوية غير محفوظ في مدار، لذلك يُدرج رقم الطالب ورقم الجلوس.</p>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
          <button type="button" disabled={d.absences.length === 0} onClick={exportAbsences} style={btnStyle(t, true)}>تصدير غياب الاختبارات والأعذار</button>
          <button type="button" disabled={d.seats.length === 0} onClick={exportSeats} style={btnStyle(t, true)}>تصدير توزيع اللجان وأرقام الجلوس</button>
        </div>
        {d.absences.length === 0 && <small style={{display: 'block', marginTop: 8, color: '#4a6072'}}>سجّل الغياب في تبويب «غياب الاختبارات» ليظهر في التصدير.</small>}
        {d.seats.length === 0 && <small style={{display: 'block', marginTop: 4, color: '#4a6072'}}>وزّع {SS} على اللجان ليظهر كشف الجلوس.</small>}
      </section>

      <section className="no-print" style={cardStyle}>
        <b>جدول اختبار لكل صف</b>
        <p style={{margin: '6px 0', color: '#4a6072'}}>اطبع جدول صف واحد، أو انسخه نصًّا للصقه في مجموعة أولياء الأمور. الجدول لا يتضمن أسماء {SS}.</p>
        {usedGrades.length === 0 && <p style={{margin: 0, color: '#4a6072'}}>أضف الاختبارات في «جدول الاختبارات» أولًا.</p>}
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8}}>
          {usedGrades.map(g => (
            <span key={g} style={{display: 'inline-flex', gap: 6, flexWrap: 'wrap'}}>
              <button type="button" onClick={() => setPrint({kind: 'grade', grade: g})} style={btnStyle(t)}>طباعة جدول {g}</button>
              <button type="button" onClick={() => copy([`جدول اختبارات ${g} — ${d.term?.title ?? ''}`, school ?? '', '', ...d.sessions.filter(s => s.grade === g).sort((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot).map(s => `${formatDay(s.day)} (${hijri(s.day)}): ${s.subject_name}${s.start_time ? ` من ${s.start_time}${s.end_time ? ` إلى ${s.end_time}` : ''}` : ''}`)].join('\n'), g)} style={btnStyle(t)}>{copied === g ? 'تم النسخ ✓' : `نسخ جدول ${g}`}</button>
              <button type="button" onClick={() => setPrint({kind: 'grade-slips', grade: g})} style={btnStyle(t)}>بطاقات {g}</button>
            </span>
          ))}
        </div>
      </section>

      <section className="no-print" style={cardStyle}>
        <b>بطاقة {S} ورقم الجلوس لولي الأمر</b>
        <p style={{margin: '6px 0', color: '#4a6072'}}>اختر {S} واحدًا. البطاقة والرسالة تعرضان جدوله ولجنته ورقم جلوسه فقط، بلا أسماء {SS} الآخرين وبلا الغياب أو الأعذار. تُرسل الرسالة إلى جوال ولي الأمر المحفوظ في صفحة الفصل، أو تختار جهة الاتصال في واتساب.</p>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10}}>
          <select aria-label="الصف" value={grade} onChange={e => { setGrade(e.target.value); setStudentId(''); }} style={inputStyle}>
            <option value="">كل الصفوف</option>
            {d.grades.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
          <input aria-label={`بحث عن ${S}`} placeholder={`ابحث باسم ${S} أو الفصل أو رقم الجلوس`} value={q} onChange={e => setQ(e.target.value)} style={{...inputStyle, flex: 1, minWidth: 220}}/>
        </div>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
          {filtered.map(st => (
            <button key={st.id} type="button" onClick={() => setStudentId(st.id)} style={btnStyle(t, studentId === st.id)}>
              {st.full_name} — {st.class_name}{d.seatByStudent.get(st.id) ? ` (${d.seatByStudent.get(st.id)!.seat_no})` : ''}
            </button>
          ))}
        </div>
        {filtered.length === 0 && <p style={{margin: '8px 0 0', color: '#4a6072'}}>لا يوجد {S} مطابق.</p>}
      </section>

      {selected && selectedStudent && (
        <section style={cardStyle}>
          <div className="no-print" style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12}}>
            <button type="button" onClick={() => setPrint({kind: 'slip', studentId: selected.studentId})} style={btnStyle(t, true)}>طباعة البطاقة</button>
            <button type="button" onClick={() => copy(parentExamMessage(selected, girls), 'msg')} style={btnStyle(t)}>{copied === 'msg' ? 'تم النسخ ✓' : 'نسخ رسالة ولي الأمر'}</button>
            <a href={waLink(parentExamMessage(selected, girls), phone)} target="_blank" rel="noopener noreferrer" style={{...btnStyle(t, true), textDecoration: 'none', display: 'inline-flex', alignItems: 'center'}}>رسالة واتساب لولي الأمر</a>
            {phone ? <small style={{alignSelf: 'center', color: '#4a6072'}}>الجوال: {showPhone(phone)}</small> : <small style={{alignSelf: 'center', color: '#4a6072'}}>لا يوجد جوال محفوظ. سيُطلب منك اختيار جهة الاتصال في واتساب. أضف الرقم من صفحة الفصل.</small>}
          </div>
          <ParentSlipView slip={selected} girls={girls} eduOffice={d.eduOffice}/>
        </section>
      )}
    </>
  );
}
