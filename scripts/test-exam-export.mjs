// اختبار تصدير Excel للاختبارات وبطاقة ولي الأمر، بلا قاعدة بيانات.
import {createRequire} from 'node:module';
import {writeFileSync, mkdirSync, readFileSync} from 'node:fs';
import {inflateRawSync} from 'node:zlib';

const require = createRequire(import.meta.url);
const root = new URL('..', import.meta.url);

async function loadTs(rel) {
  const ts = require('typescript');
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL(rel, root), 'utf8');
  const out = ts.transpileModule(src, {compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020, moduleResolution: ts.ModuleResolutionKind.Bundler}}).outputText;
  const dest = new URL(`../.tmp-test/${rel.replace(/[\\/]/g, '_')}.mjs`, import.meta.url);
  mkdirSync(new URL('../.tmp-test/', import.meta.url), {recursive: true});
  const rewritten = out.replace(/from '\.\/([^']+)'/g, (_, name) => `from './lib_${name}.ts.mjs'`).replace(/from '\.\.\/lib\/([^']+)'/g, (_, name) => `from './lib_${name}.ts.mjs'`);
  writeFileSync(dest, rewritten);
  return dest;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function unzipStored(buf) {
  // كاتب مدار يخزّن بلا ضغط، لكن نقرأ المركزي احتياطًا.
  const files = {};
  let i = 0;
  while (i < buf.length - 4) {
    if (buf.readUInt32LE(i) !== 0x04034b50) break;
    const method = buf.readUInt16LE(i + 8);
    const comp = buf.readUInt32LE(i + 18);
    const nameLen = buf.readUInt16LE(i + 26);
    const extra = buf.readUInt16LE(i + 28);
    const name = buf.slice(i + 30, i + 30 + nameLen).toString();
    const start = i + 30 + nameLen + extra;
    const data = buf.slice(start, start + comp);
    files[name] = method === 0 ? data : inflateRawSync(data);
    i = start + comp;
  }
  return files;
}

await loadTs('lib/dates.ts');
await loadTs('lib/exams.ts');
await loadTs('lib/xlsx.ts');
await loadTs('lib/exam-export.ts');
const parentUrl = await loadTs('lib/exam-parent.ts');
const xlsxUrl = new URL('../.tmp-test/lib_xlsx.ts.mjs', import.meta.url);
const exportUrl = new URL('../.tmp-test/lib_exam-export.ts.mjs', import.meta.url);
const {buildXlsx} = await import(xlsxUrl.href);
const {absenceExport, seatingExport} = await import(exportUrl.href);
const {buildParentSlip, parentExamMessage, parentSlipHtml, gradeTimetableText} = await import(parentUrl.href);

const students = [
  {id: 'stu-1', full_name: 'أحمد محمد العتيبي', grade: 'الأول المتوسط', class_name: 'الأول المتوسط / أ', guardian_phone: '966501234567'},
  {id: 'stu-2', full_name: 'خالد سعد القحطاني', grade: 'الأول المتوسط', class_name: 'الأول المتوسط / ب'},
  {id: 'stu-3', full_name: 'فهد علي الشمري', grade: 'الثاني المتوسط', class_name: 'الثاني المتوسط / أ'},
];
const sessions = [
  {id: 'ses-1', day: '2026-12-27', slot: 1, grade: 'الأول المتوسط', subject_name: 'الرياضيات', start_time: '07:30', end_time: '09:00'},
  {id: 'ses-2', day: '2026-12-28', slot: 1, grade: 'الأول المتوسط', subject_name: 'العلوم', start_time: '07:30', end_time: '09:00'},
  {id: 'ses-3', day: '2026-12-27', slot: 1, grade: 'الثاني المتوسط', subject_name: 'اللغة العربية', start_time: '07:30', end_time: '09:00'},
];
const rooms = [{id: 'rm-1', number: 1, place: 'فصل الرابع أ'}, {id: 'rm-2', number: 2, place: null}];
const seats = [
  {room_id: 'rm-1', student_id: 'stu-1', seat_no: 101},
  {room_id: 'rm-1', student_id: 'stu-3', seat_no: 102},
  {room_id: 'rm-2', student_id: 'stu-2', seat_no: 103},
];
const absences = [
  {session_id: 'ses-1', student_id: 'stu-1', reason: 'مراجعة طبية', excused: true, makeup_day: '2027-01-04', makeup_done: false},
  {session_id: 'ses-2', student_id: 'stu-2', reason: null, excused: false, makeup_day: null, makeup_done: false},
];

const abs = absenceExport({school: 'متوسطة اليرموك', term: 'اختبارات نهاية الفصل 1448هـ', girls: false, absences, sessions, students, seats, rooms});
assert(abs.rows[5][1] === 'اسم الطالب', 'عنوان اسم الطالب');
assert(abs.rows[5].includes('رقم الطالب') && abs.rows[5].includes('العذر مقبول') && abs.rows[5].includes('موعد الاختبار البديل'), 'أعمدة نور للغياب');
assert(abs.rows[6][1] === 'أحمد محمد العتيبي' && abs.rows[6][2] === 'stu-1' && abs.rows[6][10] === 'غائب بعذر' && abs.rows[6][15] === 101, 'صف غياب أحمد');
assert(abs.rows[7][1] === 'خالد سعد القحطاني' && abs.rows[7][10] === 'غائب', 'صف غياب خالد');
assert(!JSON.stringify(abs.rows).includes('فهد علي الشمري'), 'تصدير الغياب لا يدرج غير الغائبين');

const seat = seatingExport({school: 'متوسطة اليرموك', term: 'اختبارات نهاية الفصل 1448هـ', girls: false, seats, rooms, students});
assert(seat.rows[5][1] === 'رقم الجلوس' && seat.rows[5][6] === 'رقم اللجنة', 'أعمدة كشف الجلوس');
assert(seat.rows[6][1] === 101 && seat.rows[6][2] === 'أحمد محمد العتيبي' && seat.rows[6][6] === 1, 'أول صف جلوس');
assert(seat.rows.length === 9, 'ثلاثة طلاب في كشف الجلوس');

const absXlsx = buildXlsx(abs.rows, abs.sheet, abs.widths);
const seatXlsx = buildXlsx(seat.rows, seat.sheet, seat.widths);
mkdirSync(new URL('../.tmp-test/', import.meta.url), {recursive: true});
writeFileSync(new URL('../.tmp-test/exam-absences.xlsx', import.meta.url), absXlsx);
writeFileSync(new URL('../.tmp-test/exam-seats.xlsx', import.meta.url), seatXlsx);

const absFiles = unzipStored(Buffer.from(absXlsx));
const sheetXml = absFiles['xl/worksheets/sheet1.xml'].toString('utf8');
assert(sheetXml.includes('rightToLeft="1"'), 'ورقة الغياب من اليمين لليسار');
assert(sheetXml.includes('أحمد محمد العتيبي') && sheetXml.includes('غائب بعذر'), 'النص العربي داخل ملف Excel');
assert(absFiles['xl/workbook.xml'].toString('utf8').includes('غياب الاختبارات'), 'اسم ورقة الغياب');

const readExcel = (await import('read-excel-file/node')).default;
const absSheet = await readExcel(Buffer.from(absXlsx));
assert(String(absSheet[0].data[5][1]).includes('اسم الطالب'), 'قراءة عنوان Excel');
assert(String(absSheet[0].data[6][1]).includes('أحمد'), 'قراءة اسم الطالب من Excel');
const seatSheet = await readExcel(Buffer.from(seatXlsx));
assert(Number(seatSheet[0].data[6][1]) === 101, 'رقم الجلوس يبقى رقمًا');

const slip = buildParentSlip({
  school: 'متوسطة اليرموك', term: 'اختبارات نهاية الفصل 1448هـ', student: students[0],
  sessions, seat: seats[0], room: rooms[0],
});
assert(slip.studentName === 'أحمد محمد العتيبي' && slip.seatNo === 101 && slip.roomNo === 1, 'بطاقة أحمد');
assert(slip.lines.length === 2 && slip.lines.every(l => l.subject !== 'اللغة العربية'), 'جدول صف أحمد فقط');
const msg = parentExamMessage(slip, false);
assert(msg.includes('أحمد محمد العتيبي') && msg.includes('101') && msg.includes('لجنة 1') && msg.includes('الرياضيات'), 'رسالة ولي الأمر');
assert(!msg.includes('خالد') && !msg.includes('فهد') && !msg.includes('مراجعة طبية') && !msg.includes('غائب'), 'الرسالة لا تكشف طلابًا آخرين ولا الغياب');

const html = parentSlipHtml(slip, false);
writeFileSync(new URL('../.tmp-test/parent-slip.html', import.meta.url), html);
assert(html.includes('dir="rtl"') && html.includes('أحمد محمد العتيبي') && html.includes('101') && html.includes('الرياضيات'), 'عرض البطاقة');
assert(!html.includes('خالد') && !html.includes('فهد') && !html.includes('مراجعة طبية'), 'البطاقة لا تعرض طلابًا آخرين ولا العذر');

const gradeText = gradeTimetableText({school: 'متوسطة اليرموك', term: 'اختبارات نهاية الفصل 1448هـ', grade: 'الأول المتوسط', sessions});
assert(gradeText.includes('الرياضيات') && gradeText.includes('العلوم') && !gradeText.includes('أحمد') && !gradeText.includes('اللغة العربية'), 'جدول الصف بلا أسماء');

console.log('ok', {absenceRows: abs.rows.length, seatRows: seat.rows.length, slipLines: slip.lines.length, htmlBytes: html.length});
