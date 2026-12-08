// صياغة رسائل واتساب: رسالة ولي الأمر وملخص اليوم.

// مع رقم ولي الأمر تفتح المحادثة مباشرة، وبدونه يختار المعلم جهة الاتصال.
export const waLink = (text: string, phone?: string | null) => `https://wa.me/${phone ?? ''}?text=${encodeURIComponent(text)}`;

/** تاريخ عربي ميلادي مثل: الأحد ٢٩ نوفمبر ٢٠٢٦ */
export function longDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('ar-SA-u-ca-gregory', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
}

export type MsgCtx = {school: string; girls: boolean; day: string};

/** رسالة لولي الأمر عن غياب أو تأخر طالب. بدون ذكر سبب أو اتهام. */
export function parentMessage(studentName: string, status: 'absent' | 'late', c: MsgCtx): string {
  const kid = c.girls ? 'ابنتكم' : 'ابنكم';
  const what = status === 'absent'
    ? `${c.girls ? 'تغيّبت' : 'تغيّب'} عن المدرسة اليوم`
    : `${c.girls ? 'تأخرت' : 'تأخر'} عن الحضور إلى المدرسة اليوم`;
  const ask = status === 'absent' ? 'نأمل إفادتنا بسبب الغياب، ونسأل الله أن يكون خيرًا.' : 'نأمل الحرص على الحضور في الوقت المحدد.';
  return `السلام عليكم ورحمة الله وبركاته\nولي أمر ${c.girls ? 'الطالبة' : 'الطالب'}: ${studentName}\n\nنفيدكم بأن ${kid} ${what} (${longDay(c.day)}).\n${ask}\n\nمع التقدير،\n${c.school}`;
}

export type ClassSummary = {name: string; recorded: boolean; absent: string[]; late: string[]};
export type Summary = {
  school: string; day: string;
  counts: {present: number; absent: number; late: number; excused: number};
  classesTotal: number; classesRecorded: number;
  positive: number; negative: number;
  classes: ClassSummary[];
};

/** ملخص اليوم للإدارة. includeNames=false يخفي أسماء الطلاب ويبقي الأرقام فقط. */
export function summaryText(s: Summary, includeNames: boolean): string {
  const L: string[] = [];
  L.push(`ملخص يوم ${longDay(s.day)}`, s.school, '');
  L.push(`الفصول المسجَّل غيابها: ${s.classesRecorded} من ${s.classesTotal}`);
  L.push(`حاضر: ${s.counts.present} | غائب: ${s.counts.absent} | متأخر: ${s.counts.late} | بعذر: ${s.counts.excused}`);
  if (s.positive || s.negative) L.push(`السلوك: إيجابي ${s.positive} | سلبي ${s.negative}`);
  if (includeNames) {
    const rows = s.classes.filter(c => c.absent.length || c.late.length);
    if (rows.length) L.push('');
    for (const c of rows) {
      L.push(`${c.name}:`);
      if (c.absent.length) L.push(`  غائب: ${c.absent.join('، ')}`);
      if (c.late.length) L.push(`  متأخر: ${c.late.join('، ')}`);
    }
  }
  const missing = s.classes.filter(c => !c.recorded).map(c => c.name);
  if (missing.length) L.push('', `لم يُسجَّل غيابها بعد: ${missing.join('، ')}`);
  return L.join('\n');
}

/** يرسم بطاقة الملخص (أرقام فقط، بلا أسماء طلاب) ويعيدها صورة PNG. */
export function summaryCard(s: Summary, colors: {primary: string; accent: string; soft: string}): Promise<Blob | null> {
  const W = 900, H = 560;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  if (!x) return Promise.resolve(null);
  x.direction = 'rtl'; x.textAlign = 'right'; x.textBaseline = 'middle';
  x.fillStyle = colors.soft; x.fillRect(0, 0, W, H);
  x.fillStyle = colors.primary; x.fillRect(0, 0, W, 170);
  x.fillStyle = 'white'; x.font = 'bold 42px sans-serif'; x.fillText(s.school, W - 44, 62);
  x.font = '30px sans-serif'; x.fillText(`ملخص ${longDay(s.day)}`, W - 44, 118);

  const cells: [string, number, string][] = [
    ['حاضر', s.counts.present, '#1d6f6b'], ['غائب', s.counts.absent, '#a12222'],
    ['متأخر', s.counts.late, '#b26a00'], ['بعذر', s.counts.excused, '#4a6072'],
  ];
  const cw = (W - 44 * 2 - 18 * 3) / 4;
  cells.forEach(([label, n, col], i) => {
    const left = W - 44 - (i + 1) * cw - i * 18;
    x.fillStyle = 'white'; x.beginPath();
    if (x.roundRect) x.roundRect(left, 215, cw, 190, 22); else x.rect(left, 215, cw, 190);
    x.fill();
    x.textAlign = 'center'; x.fillStyle = col;
    x.font = 'bold 72px sans-serif'; x.fillText(String(n), left + cw / 2, 285);
    x.font = '30px sans-serif'; x.fillText(label, left + cw / 2, 365);
  });
  x.textAlign = 'right'; x.fillStyle = colors.primary; x.font = '28px sans-serif';
  x.fillText(`الفصول المسجَّل غيابها: ${s.classesRecorded} من ${s.classesTotal}`, W - 44, 460);
  if (s.positive || s.negative) x.fillText(`السلوك: إيجابي ${s.positive} | سلبي ${s.negative}`, W - 44, 508);
  x.textAlign = 'left'; x.fillStyle = colors.primary; x.globalAlpha = 0.6; x.font = '22px sans-serif'; x.fillText('مَدَار', 44, 530);
  return new Promise(res => cv.toBlob(b => res(b), 'image/png'));
}
