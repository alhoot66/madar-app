// مشاركة جدول اختبارات طالب واحد ورقم جلوسه مع ولي أمره. لا تتضمن طلابًا آخرين ولا غيابًا ولا أعذارًا.
import {formatDay} from './dates';
import {SLOT_NAMES} from './exams';
import {hijriDay} from './exam-export';

export type ParentSession = {day: string; slot: number; grade: string; subject_name: string; start_time: string | null; end_time: string | null};
export type ParentStudent = {id: string; full_name: string; grade: string; class_name: string; guardian_phone?: string | null};
export type ParentSeat = {student_id: string; room_id: string; seat_no: number};
export type ParentRoom = {id: string; number: number; place: string | null};

export type ParentExamLine = {day: string; dayLabel: string; hijri: string; slot: string; subject: string; time: string};
export type ParentSlip = {
  school: string; term: string; studentId: string; studentName: string; className: string; grade: string;
  seatNo: number | null; roomNo: number | null; roomPlace: string | null; lines: ParentExamLine[];
};

const slotLabel = (slot: number) => SLOT_NAMES[slot - 1] ?? `الفترة ${slot}`;
const timeLabel = (s: ParentSession) => s.start_time ? `${s.start_time}${s.end_time ? ` - ${s.end_time}` : ''}` : '';

/** جدول صف الطالب فقط، مرتبًا باليوم ثم الفترة. */
export function gradeExamLines(sessions: ParentSession[], grade: string): ParentExamLine[] {
  return sessions.filter(s => s.grade === grade)
    .sort((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot)
    .map(s => ({day: s.day, dayLabel: formatDay(s.day), hijri: hijriDay(s.day), slot: slotLabel(s.slot), subject: s.subject_name, time: timeLabel(s)}));
}

/** بطاقة طالب واحد: اسمه وفصله ولجنته ورقم جلوسه وجدول صفه. */
export function buildParentSlip(opts: {
  school?: string | null; term?: string | null; student: ParentStudent;
  sessions: ParentSession[]; seat?: ParentSeat | null; room?: ParentRoom | null;
}): ParentSlip {
  const seat = opts.seat && opts.seat.student_id === opts.student.id ? opts.seat : null;
  const room = seat && opts.room && opts.room.id === seat.room_id ? opts.room : null;
  return {
    school: opts.school ?? '',
    term: opts.term ?? '',
    studentId: opts.student.id,
    studentName: opts.student.full_name,
    className: opts.student.class_name,
    grade: opts.student.grade,
    seatNo: seat?.seat_no ?? null,
    roomNo: room?.number ?? null,
    roomPlace: room?.place ?? null,
    lines: gradeExamLines(opts.sessions, opts.student.grade),
  };
}

/** رسالة واتساب لولي الأمر. لا تذكر طلابًا آخرين ولا الغياب ولا الأعذار. */
export function parentExamMessage(slip: ParentSlip, girls: boolean): string {
  const kid = girls ? 'ابنتكم' : 'ابنكم';
  const S = girls ? 'الطالبة' : 'الطالب';
  const room = slip.roomNo != null ? `لجنة ${slip.roomNo}${slip.roomPlace ? ` (${slip.roomPlace})` : ''}` : 'لم تُحدَّد بعد';
  const seat = slip.seatNo != null ? String(slip.seatNo) : 'لم يُوزَّع بعد';
  const lines = slip.lines.length
    ? slip.lines.map(l => `• ${l.dayLabel} (${l.hijri}): ${l.subject}${l.time ? ` — ${l.time}` : ''}`)
    : ['• لم يُضف جدول اختبارات هذا الصف بعد.'];
  return [
    'السلام عليكم ورحمة الله وبركاته',
    `ولي أمر ${S}: ${slip.studentName}`,
    '',
    `نفيدكم بجدول اختبارات ${kid} ورقم ${girls ? 'جلوسها' : 'جلوسه'} في ${slip.term || 'فترة الاختبارات'}.`,
    `الفصل: ${slip.className || slip.grade}`,
    `رقم الجلوس: ${seat}`,
    `اللجنة: ${room}`,
    '',
    'جدول الاختبارات:',
    ...lines,
    '',
    'نأمل الحضور قبل موعد الاختبار بوقت كافٍ، مع إحضار ما يلزم.',
    '',
    'مع التقدير،',
    slip.school,
  ].join('\n');
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** صفحة HTML عربية للبطاقة، للاختبار والمعاينة. تعرض طالبًا واحدًا فقط. */
export function parentSlipHtml(slip: ParentSlip, girls: boolean): string {
  const S = girls ? 'الطالبة' : 'الطالب';
  const room = slip.roomNo != null ? `لجنة ${slip.roomNo}${slip.roomPlace ? ` — ${slip.roomPlace}` : ''}` : 'لم تُحدَّد بعد';
  const seat = slip.seatNo != null ? String(slip.seatNo) : 'لم يُوزَّع بعد';
  const rows = slip.lines.map(l => `<tr><td>${esc(l.dayLabel)}</td><td>${esc(l.hijri)}</td><td>${esc(l.slot)}</td><td>${esc(l.subject)}</td><td>${esc(l.time || '—')}</td></tr>`).join('');
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8"/>
<title>بطاقة اختبار ${esc(slip.studentName)}</title>
<style>
  body{font-family:Tahoma,Arial,sans-serif;margin:24px;color:#111;background:#fff}
  h1,h2{margin:6px 0;text-align:center}
  .meta{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:16px 0}
  .box{border:1.5px solid #333;border-radius:8px;padding:10px 12px}
  table{width:100%;border-collapse:collapse;margin-top:12px}
  th,td{border:1.5px solid #333;padding:7px 8px;text-align:center}
  th{background:#e9eef2}
  .note{margin-top:16px;font-size:13px;color:#333}
</style>
</head>
<body>
  <div>المملكة العربية السعودية — وزارة التعليم</div>
  <h1>${esc(slip.school)}</h1>
  <h2>بطاقة اختبار ${esc(S)}</h2>
  <div style="text-align:center">${esc(slip.term)}</div>
  <div class="meta">
    <div class="box"><b>اسم ${esc(S)}:</b> ${esc(slip.studentName)}</div>
    <div class="box"><b>الفصل:</b> ${esc(slip.className || slip.grade)}</div>
    <div class="box"><b>رقم الجلوس:</b> ${esc(seat)}</div>
    <div class="box"><b>اللجنة:</b> ${esc(room)}</div>
  </div>
  <table>
    <thead><tr><th>اليوم</th><th>التاريخ الهجري</th><th>الفترة</th><th>المادة</th><th>الوقت</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5">لم يُضف جدول اختبارات هذا الصف بعد.</td></tr>'}</tbody>
  </table>
  <p class="note">هذه البطاقة خاصة بولي أمر ${esc(S)} المذكور أعلاه، ولا تتضمن بيانات طلاب آخرين.</p>
</body>
</html>`;
}

/** نص جدول صف واحد لأولياء الأمور، بلا أسماء طلاب. */
export function gradeTimetableText(opts: {school?: string | null; term?: string | null; grade: string; sessions: ParentSession[]}): string {
  const lines = gradeExamLines(opts.sessions, opts.grade);
  return [`جدول اختبارات ${opts.grade} — ${opts.term ?? ''}`, opts.school ?? '', '',
    ...lines.map(l => `${l.dayLabel} (${l.hijri}): ${l.subject}${l.time ? ` من ${l.time.replace(' - ', ' إلى ')}` : ''}`)].join('\n');
}
