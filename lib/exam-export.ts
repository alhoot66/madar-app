// تصدير Excel لقسم الاختبارات: غياب الاختبارات وكشف توزيع اللجان، بعناوين عربية وورقة من اليمين لليسار.
// يستخدم نفس كاتب xlsx في مدار (النص يبقى نصًا حتى لا يحوّل Excel المعرّفات إلى أرقام).
import {formatDay} from './dates';
import {SLOT_NAMES} from './exams';

export type ExportStudent = {id: string; full_name: string; grade: string; class_name: string};
export type ExportSession = {id: string; day: string; slot: number; grade: string; subject_name: string; start_time: string | null; end_time: string | null};
export type ExportAbsence = {session_id: string; student_id: string; reason: string | null; excused: boolean; makeup_day: string | null; makeup_done: boolean};
export type ExportRoom = {id: string; number: number; place: string | null};
export type ExportSeat = {room_id: string; student_id: string; seat_no: number};

export type ExamExport = {filename: string; sheet: string; rows: (string | number)[][]; widths: number[]};

/** تاريخ هجري أم القرى مثل 1448/7/16هـ، أو فارغ إن تعذر التحويل. */
export function hijriDay(day: string): string {
  try {
    const p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {day: 'numeric', month: 'numeric', year: 'numeric'}).formatToParts(new Date(`${day}T12:00:00`));
    const g = (k: string) => p.find(x => x.type === k)?.value ?? '';
    return `${g('year')}/${g('month')}/${g('day')}هـ`;
  } catch { return ''; }
}

export function excelFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim() || 'تصدير.xlsx';
}

const slotLabel = (slot: number) => SLOT_NAMES[slot - 1] ?? `الفترة ${slot}`;
const timeLabel = (s: ExportSession) => s.start_time ? `${s.start_time}${s.end_time ? ` - ${s.end_time}` : ''}` : '';
const yesNo = (v: boolean) => v ? 'نعم' : 'لا';

function header(school: string | null | undefined, title: string, term: string | null | undefined, note: string): (string | number)[][] {
  return [[school ?? ''], [title], [term ?? ''], [note], []];
}

/**
 * كشف غياب الاختبارات والأعذار لمرجع نور.
 * رقم الهوية غير محفوظ في مدار (سياسة الخصوصية)، فيُدرج رقم الطالب ورقم الجلوس إن وُجدا.
 */
export function absenceExport(opts: {
  school?: string | null; term?: string | null; girls: boolean;
  absences: ExportAbsence[]; sessions: ExportSession[]; students: ExportStudent[];
  seats: ExportSeat[]; rooms: ExportRoom[];
}): ExamExport {
  const S = opts.girls ? 'الطالبة' : 'الطالب';
  const sessionById = new Map(opts.sessions.map(s => [s.id, s]));
  const studentById = new Map(opts.students.map(s => [s.id, s]));
  const seatByStudent = new Map(opts.seats.map(s => [s.student_id, s]));
  const roomById = new Map(opts.rooms.map(r => [r.id, r]));
  const list = [...opts.absences].sort((a, b) => {
    const sa = sessionById.get(a.session_id), sb = sessionById.get(b.session_id);
    const ta = studentById.get(a.student_id), tb = studentById.get(b.student_id);
    return (sa?.day ?? '').localeCompare(sb?.day ?? '') || (sa?.slot ?? 0) - (sb?.slot ?? 0)
      || (ta?.class_name ?? '').localeCompare(tb?.class_name ?? '', 'ar')
      || (ta?.full_name ?? '').localeCompare(tb?.full_name ?? '', 'ar');
  });
  const rows: (string | number)[][] = [
    ...header(opts.school, `كشف غياب الاختبارات والأعذار — ${S}`, opts.term, 'للتوثيق ومرجع الإدخال في نور. رقم الهوية غير محفوظ في مدار.'),
    ['م', `اسم ${S}`, 'رقم الطالب', 'الصف', 'الفصل', 'المادة', 'الفترة', 'وقت الفترة', 'تاريخ الاختبار', 'التاريخ الهجري',
      'حالة الغياب', 'العذر مقبول', 'السبب', 'موعد الاختبار البديل', 'تم الاختبار البديل', 'رقم الجلوس', 'رقم اللجنة', 'مكان اللجنة'],
    ...list.map((a, i) => {
      const se = sessionById.get(a.session_id);
      const st = studentById.get(a.student_id);
      const seat = seatByStudent.get(a.student_id);
      const room = seat ? roomById.get(seat.room_id) : undefined;
      return [
        i + 1,
        st?.full_name ?? '',
        a.student_id,
        st?.grade ?? se?.grade ?? '',
        st?.class_name ?? '',
        se?.subject_name ?? '',
        se ? slotLabel(se.slot) : '',
        se ? timeLabel(se) : '',
        se ? formatDay(se.day) : '',
        se ? hijriDay(se.day) : '',
        a.excused ? 'غائب بعذر' : 'غائب',
        yesNo(a.excused),
        a.reason ?? '',
        a.makeup_day ? formatDay(a.makeup_day) : '',
        a.excused ? yesNo(a.makeup_done) : '',
        seat?.seat_no ?? '',
        room?.number ?? '',
        room?.place ?? '',
      ];
    }),
  ];
  return {
    filename: excelFileName(`غياب-الاختبارات-${opts.term ?? 'فترة'}.xlsx`),
    sheet: 'غياب الاختبارات',
    rows,
    widths: [6, 32, 38, 18, 22, 18, 16, 16, 22, 16, 14, 12, 24, 22, 16, 12, 12, 20],
  };
}

/** كشف توزيع اللجان وأرقام الجلوس للطباعة ومرجع نور. */
export function seatingExport(opts: {
  school?: string | null; term?: string | null; girls: boolean;
  seats: ExportSeat[]; rooms: ExportRoom[]; students: ExportStudent[];
}): ExamExport {
  const S = opts.girls ? 'الطالبة' : 'الطالب';
  const studentById = new Map(opts.students.map(s => [s.id, s]));
  const roomById = new Map(opts.rooms.map(r => [r.id, r]));
  const list = [...opts.seats].sort((a, b) => {
    const ra = roomById.get(a.room_id)?.number ?? 0, rb = roomById.get(b.room_id)?.number ?? 0;
    return ra - rb || a.seat_no - b.seat_no;
  });
  const rows: (string | number)[][] = [
    ...header(opts.school, `كشف توزيع اللجان وأرقام الجلوس — ${S}`, opts.term, 'للطباعة ومرجع نور. رقم الهوية غير محفوظ في مدار.'),
    ['م', 'رقم الجلوس', `اسم ${S}`, 'رقم الطالب', 'الصف', 'الفصل', 'رقم اللجنة', 'مكان اللجنة'],
    ...list.map((s, i) => {
      const st = studentById.get(s.student_id);
      const room = roomById.get(s.room_id);
      return [i + 1, s.seat_no, st?.full_name ?? '', s.student_id, st?.grade ?? '', st?.class_name ?? '', room?.number ?? '', room?.place ?? ''];
    }),
  ];
  return {
    filename: excelFileName(`توزيع-اللجان-${opts.term ?? 'فترة'}.xlsx`),
    sheet: 'توزيع اللجان',
    rows,
    widths: [6, 14, 32, 38, 18, 22, 12, 22],
  };
}
