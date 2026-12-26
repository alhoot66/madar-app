'use client';
// ٥. المحاضر والنماذج: محضر استلام وتسليم أوراق الإجابة (لكل لجنة في فترة، معبّأ)،
// ومحضر غياب طالب، ومحضر حالة غش (معبّأ بالطالب أو فارغ).
import {useState} from 'react';
import {formatDay} from '../../../lib/dates';
import {SLOT_NAMES} from '../../../lib/exams';
import {btnStyle, cardStyle, inputStyle} from '../PrincipalShell';
import {AnswerSheetsForm, CheatingForm, ExamAbsenceForm} from './ExamForms';
import type {TabProps} from './ExamsPage';

type View = {kind: 'sheets'; slot: string} | {kind: 'absence' | 'cheating'; student: string; session: string};

export function FormsTab({d, t, girls, school}: TabProps) {
  const [slot, setSlot] = useState('');
  const [student, setStudent] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [view, setView] = useState<View | null>(null);
  const S = girls ? 'الطالبة' : 'الطالب';
  const head = {school, eduOffice: d.eduOffice, term: d.term?.title, girls};

  if (view) {
    let body: React.ReactNode = null;
    if (view.kind === 'sheets') {
      const [day, sl] = view.slot ? [view.slot.split('|')[0], Number(view.slot.split('|')[1])] : ['', 0];
      const rooms = view.slot ? d.roomsAt(day, sl) : [];
      const sessions = d.sessions.filter(s => s.day === day && s.slot === sl);
      body = rooms.length === 0
        ? <AnswerSheetsForm {...head}/>
        : rooms.map((r, i) => {
            const ss = d.seats.filter(s => s.room_id === r.id).map(s => d.studentById.get(s.student_id)).filter(Boolean);
            const subjects = sessions.map(se => ({grade: se.grade, subject: se.subject_name, count: ss.filter(st => st!.grade === se.grade).length})).filter(x => x.count > 0);
            const inv = d.invig.filter(v => v.day === day && v.slot === sl && v.room_id === r.id).map(v => d.memberName.get(v.teacher_id) ?? '');
            return (
              <div key={r.id} className={i > 0 ? 'page-break' : ''}>
                <AnswerSheetsForm {...head} day={day} slot={SLOT_NAMES[sl - 1]} room={`${r.number}${r.place ? ` (${r.place})` : ''}`} subjects={subjects} count={subjects.reduce((n, x) => n + x.count, 0)} invigilators={inv}/>
              </div>
            );
          });
    } else {
      const st = view.student ? d.studentById.get(view.student) : undefined;
      const seat = st ? d.seatByStudent.get(st.id) : undefined;
      const room = seat ? d.roomById.get(seat.room_id) : undefined;
      const se = d.sessions.find(s => s.id === view.session);
      const p = {...head, student: st?.full_name, className: st?.class_name, seat: seat?.seat_no, room: room ? String(room.number) : undefined, day: se?.day, slot: se ? SLOT_NAMES[se.slot - 1] : undefined, subject: se?.subject_name};
      body = view.kind === 'absence' ? <ExamAbsenceForm {...p}/> : <CheatingForm {...p}/>;
    }
    return (
      <section style={cardStyle}>
        <div className="no-print" style={{display: 'flex', gap: 8, marginBottom: 12}}>
          <button type="button" onClick={() => setView(null)} style={btnStyle(t)}>رجوع</button>
          <button type="button" onClick={() => window.print()} style={btnStyle(t, true)}>طباعة</button>
        </div>
        {body}
      </section>
    );
  }

  const studentSessions = (() => {
    const st = d.studentById.get(student);
    return st ? d.sessions.filter(s => s.grade === st.grade).sort((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot) : d.sessions;
  })();

  return (
    <>
      <section className="no-print" style={cardStyle}>
        <b>محضر استلام وتسليم أوراق الإجابة</b>
        <p style={{margin: '6px 0', color: '#4a6072'}}>اختر الفترة فيُطبع محضر لكل لجنة، معبّأ بالمواد وعدد {girls ? 'الطالبات' : 'الطلاب'} وأسماء الملاحظين. أو اطبع نموذجًا فارغًا.</p>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
          <select aria-label="الفترة" value={slot} onChange={e => setSlot(e.target.value)} style={{...inputStyle, minWidth: 260}}>
            <option value="">نموذج فارغ</option>
            {d.slots.map(x => <option key={`${x.day}|${x.slot}`} value={`${x.day}|${x.slot}`}>{formatDay(x.day)} — {SLOT_NAMES[x.slot - 1]}</option>)}
          </select>
          <button type="button" onClick={() => setView({kind: 'sheets', slot})} style={btnStyle(t, true)}>عرض للطباعة</button>
        </div>
      </section>

      <section className="no-print" style={cardStyle}>
        <b>محضر غياب {S} / محضر حالة غش</b>
        <p style={{margin: '6px 0', color: '#4a6072'}}>اختر {S} والاختبار ليُعبّأ المحضر تلقائيًا، أو اتركهما فارغين لنموذج فارغ. (محضر الغياب موجود أيضًا بجانب كل غياب في تبويب «غياب الاختبارات».)</p>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
          <select aria-label={S} value={student} onChange={e => { setStudent(e.target.value); setSessionId(''); }} style={{...inputStyle, minWidth: 240}}>
            <option value="">بدون اسم (فارغ)</option>
            {[...d.students].sort((a, b) => a.class_name.localeCompare(b.class_name, 'ar') || a.full_name.localeCompare(b.full_name, 'ar')).map(s => <option key={s.id} value={s.id}>{s.full_name} — {s.class_name}</option>)}
          </select>
          <select aria-label="الاختبار" value={sessionId} onChange={e => setSessionId(e.target.value)} style={{...inputStyle, minWidth: 260}}>
            <option value="">بدون اختبار (فارغ)</option>
            {studentSessions.map(s => <option key={s.id} value={s.id}>{formatDay(s.day)} — {s.grade}: {s.subject_name}</option>)}
          </select>
        </div>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10}}>
          <button type="button" onClick={() => setView({kind: 'absence', student, session: sessionId})} style={btnStyle(t, true)}>محضر غياب عن اختبار</button>
          <button type="button" onClick={() => setView({kind: 'cheating', student, session: sessionId})} style={btnStyle(t, true)}>محضر حالة غش</button>
        </div>
      </section>

      <section className="no-print" style={cardStyle}>
        <b>نماذج أخرى جاهزة</b>
        <ul style={{margin: '6px 0', lineHeight: 2}}>
          <li>جدول الاختبارات: تبويب «جدول الاختبارات» ← «طباعة الجدول»، أو طباعة جدول كل صف.</li>
          <li>تصدير غياب الاختبارات وتوزيع اللجان إلى Excel لنور، وبطاقة الطالب لولي الأمر: تبويب «التصدير ومشاركة ولي الأمر».</li>
          <li>بطاقات الجلوس، كشوف اللجان (حضور وغياب وتوقيع)، ملصقات الأبواب: تبويب «اللجان وأرقام الجلوس».</li>
          <li>جدول الملاحظة، وتكليف كل {girls ? 'معلمة' : 'معلم'} بالملاحظة: تبويب «الملاحظة».</li>
        </ul>
      </section>
    </>
  );
}
