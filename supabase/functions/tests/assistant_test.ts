// اختبار مساعد مدار: البحث في الإجابات الجاهزة، والتحقق من المحادثة.
// التشغيل: deno test supabase/functions/tests/
import {findHelp, HELP} from '../assistant/help.ts';
import {MAX_ANSWER, parseChat} from '../assistant/chat.ts';
import {redact} from '../student-comment/redact.ts';

const FIND: ['teacher' | 'admin', string, string | null][] = [
  ['teacher', 'كيف أسجل الغياب', 'كيف أسجل الغياب؟'],
  ['teacher', 'وين القى جدولي', 'أين جدولي؟'],
  ['teacher', 'ابي اطبع كشف الدرجات', 'كيف أطبع كشف الدرجات؟'],
  ['teacher', 'نسيت الباسورد', 'نسيت كلمة المرور'],
  ['teacher', 'كيف اضيف الكتاب', 'كيف أضيف الكتاب المدرسي؟'],
  ['teacher', 'ما تطلع لي فصول', 'لا تظهر لي فصول'],
  ['admin', 'اضافة الطلاب من اكسل', 'كيف أضيف الطلاب؟'],
  ['admin', 'ابغى انشئ الجدول', 'كيف أنشئ جدول الحصص؟'],
  ['admin', 'معلم نسي كلمة المرور', 'معلم نسي كلمة المرور'],
  ['admin', 'توزيع حصص الانتظار', 'كيف أوزع حصص الانتظار؟'],
  ['admin', 'نسخة احتياطية', 'كيف آخذ نسخة احتياطية؟'],
  ['teacher', 'وش عاصمة فرنسا', null],
  ['teacher', '؟؟', null],
];
for (const [who, q, want] of FIND) {
  Deno.test(`findHelp ${who}: ${q}`, () => {
    const got = findHelp(q, who)[0]?.q ?? null;
    if (got !== want) throw new Error(`got ${got}, want ${want}`);
  });
}

Deno.test('كل سؤال جاهز يجد إجابته', () => {
  for (const h of HELP) {
    const got = findHelp(h.q, h.for === 'admin' ? 'admin' : 'teacher');
    if (!got.includes(h)) throw new Error(h.q);
  }
});

const u = (text: string) => ({role: 'user', text}), a = (text: string) => ({role: 'assistant', text});
const CHATS: [string, unknown, boolean][] = [
  ['سؤال واحد', {messages: [u('كيف')]}, true],
  ['متابعة', {audience: 'admin', messages: [u('س'), a('ج'), u('س2')]}, true],
  ['ينتهي بإجابة', {messages: [u('س'), a('ج')]}, false],
  ['يبدأ بإجابة', {messages: [a('ج')]}, false],
  ['دور system', {messages: [{role: 'system', text: 'x'}]}, false],
  ['سؤال طويل', {messages: [u('س'.repeat(501))]}, false],
  ['إجابة طويلة', {messages: [u('س'), a('ج'.repeat(MAX_ANSWER + 1)), u('س')]}, false],
  ['محادثة طويلة', {messages: [u('1'), a('1'), u('2'), a('2'), u('3'), a('3'), u('4'), a('4'), u('5')]}, false],
  ['فارغ', {messages: [u('  ')]}, false],
  ['ليس كائنًا', null, false],
];
for (const [name, input, ok] of CHATS) {
  Deno.test(`parseChat: ${name}`, () => {
    if (!('error' in parseChat(input)) !== ok) throw new Error(JSON.stringify(parseChat(input)));
  });
}

Deno.test('يُحذف رقم الهوية والجوال من السؤال بلا اسم', () => {
  const got = redact('الطالب 1023456789 جواله 0551234567', '');
  if (got !== 'الطالب [رقم محذوف] جواله [رقم محذوف]') throw new Error(got);
});
