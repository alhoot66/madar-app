// إعداد الاختبارات: أنواع الاختبار والأسئلة، وحساب الدرجات، وما ينقص الورقة قبل الطباعة.
import type {SupabaseClient} from '@supabase/supabase-js';
import {fetchAll} from './fetch-all';

export {sameSubject, sameGrade, canonicalGrade, canonicalSubject} from './curriculum';

export type TestKind = 'diagnostic' | 'periodic' | 'final';
export const KINDS: {value: TestKind; label: string; icon: string; hint: string}[] = [
  {value: 'diagnostic', label: 'اختبار تشخيصي', icon: '🔎', hint: 'لمعرفة المستوى قبل البدء'},
  {value: 'periodic', label: 'اختبار فتري', icon: '📘', hint: 'خلال الفصل الدراسي'},
  {value: 'final', label: 'اختبار نهائي', icon: '🎓', hint: 'في نهاية الفصل الدراسي'},
];
export const kindLabel = (k: TestKind) => KINDS.find(x => x.value === k)?.label ?? 'اختبار';

export type QuestionType = 'mcq' | 'tf' | 'fill' | 'essay';
export type Question = {
  id: string;
  type: QuestionType;
  text: string;
  marks: number;
  /** الاختيار من متعدد فقط. */
  options?: string[];
  /** رقم الخيار الصحيح، أو صح/خطأ، أو نص الإجابة. */
  answer?: number | boolean | string;
  /** المقالي: عدد أسطر الإجابة. */
  lines?: number;
};

export const TYPES: {value: QuestionType; label: string; head: string}[] = [
  {value: 'mcq', label: 'اختيار من متعدد', head: 'اختر الإجابة الصحيحة فيما يلي'},
  {value: 'tf', label: 'صح أو خطأ', head: 'ضع علامة (✓) أمام العبارة الصحيحة وعلامة (✗) أمام العبارة الخاطئة'},
  {value: 'fill', label: 'أكمل الفراغ', head: 'أكمل الفراغات التالية'},
  {value: 'essay', label: 'سؤال مقالي', head: 'أجب عن الأسئلة التالية'},
];
const GIRLS_HEAD: Record<QuestionType, string> = {
  mcq: 'اختاري الإجابة الصحيحة فيما يلي',
  tf: 'ضعي علامة (✓) أمام العبارة الصحيحة وعلامة (✗) أمام العبارة الخاطئة',
  fill: 'أكملي الفراغات التالية',
  essay: 'أجيبي عن الأسئلة التالية',
};

export type TeacherTest = {
  id: string; kind: TestKind; subject: string; grade: string; school_year: number; term: number;
  test_day: string | null; minutes: number | null; note: string; questions: Question[]; updated_at: string;
};
export const TEST_COLUMNS = 'id,kind,subject,grade,school_year,term,test_day,minutes,note,questions,updated_at';

export const LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
export const ORDINALS = ['الأول', 'الثاني', 'الثالث', 'الرابع'];
export const MAX_QUESTIONS = 100;

export function newQuestion(type: QuestionType): Question {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  if (type === 'mcq') return {id, type, text: '', marks: 1, options: ['', '', '', '']};
  if (type === 'essay') return {id, type, text: '', marks: 2, lines: 4};
  return {id, type, text: '', marks: 1};
}

export const sumMarks = (qs: Question[]) => Math.round(qs.reduce((n, q) => n + (Number(q.marks) || 0), 0) * 100) / 100;

/** تجمع الورقة أسئلة كل نوع في سؤال رئيس واحد: السؤال الأول، الثاني... */
export function sectionsOf(qs: Question[], girls: boolean): {type: QuestionType; head: string; questions: Question[]; marks: number}[] {
  return TYPES
    .map(t => ({type: t.value, head: girls ? GIRLS_HEAD[t.value] : t.head, questions: qs.filter(q => q.type === t.value)}))
    .filter(s => s.questions.length)
    .map(s => ({...s, marks: sumMarks(s.questions)}));
}

/** ما ينقص هذا السؤال، أو نص فارغ إن كان جاهزًا. */
export function missing(q: Question): string {
  if (!q.text.trim()) return 'اكتب نص السؤال';
  if (q.type === 'mcq') {
    if ((q.options ?? []).filter(o => o.trim()).length < 2) return 'اكتب خيارين على الأقل';
    if (typeof q.answer !== 'number' || !q.options?.[q.answer]?.trim()) return 'حدّد الإجابة الصحيحة';
  }
  if (q.type === 'tf' && typeof q.answer !== 'boolean') return 'حدّد الإجابة: صح أو خطأ';
  return '';
}

/** رسالة مفهومة لأخطاء القاعدة والشبكة. */
export function testError(message: string, fallback: string): string {
  if (/could not find|does not exist|schema cache/i.test(message)) return 'هذه الميزة تحتاج تنفيذ 067 ثم 068 ثم ملفات البذرة في supabase/seed بالترتيب المذكور في طلب الدمج.';
  if (/failed to fetch|network|load failed/i.test(message)) return 'لا يوجد اتصال بالإنترنت. ما كتبته باقٍ في الصفحة، اضغط «حفظ» عند رجوع الاتصال.';
  return fallback;
}

/** سؤال من بنك مدار أو من اختبارات المعلم السابقة. */
export type BankQuestion = Omit<Question, 'id'> & {key: string; subject: string; grade: string; branch: string; unit: string; term: number; needs_review?: boolean};

export type FormItem = {code: string; marks: number};
export type ReadyForm = {
  code: string; subject: string; grade: string; term: number; kind: TestKind; variant: string;
  title: string; minutes: number; total_marks: number; note: string; items: FormItem[]; needs_review: boolean;
};

const asAnswer = (type: QuestionType, answer: unknown): Question['answer'] => {
  if (type === 'mcq') return typeof answer === 'number' ? answer : Number(answer);
  if (type === 'tf') return answer === true || answer === 'true' || answer === 't';
  return answer == null ? undefined : String(answer);
};

/** بنك مدار، وأسئلة المعلم في اختباراته (ما عدا الاختبار المفتوح). */
export async function loadBank(db: SupabaseClient, exceptTest?: string): Promise<{madar: BankQuestion[]; mine: BankQuestion[]}> {
  const tests = db.from('teacher_tests').select('id,kind,subject,grade,term,questions');
  const cols = 'code,subject,grade,term,branch,unit,type,text,options,answer,marks';
  const [bank, own] = await Promise.all([
    fetchAll<Omit<BankQuestion, 'key'> & {code: string}>((a, b) => db.from('test_bank').select(`${cols},needs_review`).order('code').range(a, b))
      .catch(() => fetchAll<Omit<BankQuestion, 'key'> & {code: string}>((a, b) => db.from('test_bank').select(cols).order('code').range(a, b))),
    (exceptTest ? tests.neq('id', exceptTest) : tests).order('updated_at', {ascending: false}).limit(200),
  ]);
  if (own.error) throw new Error(own.error.message);
  const seen = new Set<string>(); // السؤال المنسوخ بين اختبارين يظهر مرة واحدة
  const mine = ((own.data ?? []) as Pick<TeacherTest, 'id' | 'kind' | 'subject' | 'grade' | 'term' | 'questions'>[]).flatMap(x => x.questions
    .filter(q => { const k = `${q.type}|${q.text.trim()}`; if (!q.text.trim() || seen.has(k)) return false; seen.add(k); return true; })
    .map(({id, ...q}) => ({...q, key: `${x.id}|${id}`, subject: x.subject, grade: x.grade, branch: '', unit: kindLabel(x.kind), term: x.term})));
  return {madar: bank.map(({code, ...q}) => ({...q, options: q.options ?? undefined, answer: asAnswer(q.type, q.answer), key: code, term: q.term ?? 1})), mine};
}

export async function loadForms(db: SupabaseClient): Promise<ReadyForm[]> {
  return fetchAll<ReadyForm>((a, b) => db.from('test_forms').select('code,subject,grade,term,kind,variant,title,minutes,total_marks,note,items,needs_review').order('code').range(a, b));
}

export async function questionsForForm(db: SupabaseClient, form: ReadyForm): Promise<Question[]> {
  const codes = form.items.map(i => i.code);
  const {data, error} = await db.from('test_bank').select('code,type,text,options,answer,marks').in('code', codes);
  if (error) throw new Error(error.message);
  const map = new Map((data ?? []).map(r => [r.code as string, r]));
  return form.items.map(item => {
    const q = map.get(item.code);
    if (!q) return {...newQuestion('essay'), text: 'سؤال غير موجود في البنك', marks: item.marks};
    const type = q.type as QuestionType;
    return {...newQuestion(type), text: q.text as string, marks: item.marks, ...(q.options ? {options: q.options as string[]} : {}), answer: asAnswer(type, q.answer), ...(type === 'essay' ? {lines: 4} : {})};
  });
}

export const toQuestion = ({type, text, marks, options, answer, lines}: BankQuestion): Question =>
  ({...newQuestion(type), text, marks: Number(marks), ...(options ? {options} : {}), ...(answer != null ? {answer} : {}), ...(lines != null ? {lines} : {})});

/** نموذج جاهز: n سؤالًا عشوائيًا موزعة بالتساوي على الأنواع المتاحة. */
export function pickModel(list: BankQuestion[], n: number): BankQuestion[] {
  const groups = TYPES.map(t => shuffle(list.filter(q => q.type === t.value))).filter(g => g.length);
  const out: BankQuestion[] = [];
  while (out.length < n && groups.some(g => g.length)) for (const g of groups) { const q = g.pop(); if (q && out.length < n) out.push(q); }
  return out;
}

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
