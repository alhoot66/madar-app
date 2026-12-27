// الدرجات والكشوف: بنود التوزيع، والعام والفصل الدراسي، وقراءة الدرجة المكتوبة.
import type {SupabaseClient} from '@supabase/supabase-js';

export type GradeItem = {key: string; name: string; max: number};
export type Pair = {classId: string; subjectId: string};
export type Progress = {class_id: string; subject_id: string; students: number; complete: number; scores: number; average: number | null; max_total: number; updated_at: string};

export const TERMS: {value: number; label: string}[] = [
  {value: 1, label: 'الفصل الدراسي الأول'}, {value: 2, label: 'الفصل الدراسي الثاني'},
];
export const termLabel = (n: number) => TERMS.find(t => t.value === n)?.label ?? `الفصل الدراسي ${n}`;

/** العام الدراسي الهجري يُسمّى بالسنة التي يبدأ فيها (أغسطس)، والفصل الثاني يبدأ في منتصف يناير تقريبًا. */
export function currentYearTerm(d = new Date()): {year: number; term: number} {
  const start = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  const hijri = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {year: 'numeric'}).format(new Date(start, 8, 1));
  const first = d.getMonth() >= 7 || (d.getMonth() === 0 && d.getDate() < 16);
  return {year: Number(hijri.replace(/\D/g, '')), term: first ? 1 : 2};
}

const EXAM_SUBJECT = /رياضيات|علوم|لغتي|عربي|[إا]نجليزي|صيني|فيزياء|كيمياء|[أا]حياء/;

/** توزيع مقترح من 100، ويعدّله المعلم كما يريد. */
export function defaultItems(subject: string): GradeItem[] {
  return EXAM_SUBJECT.test(subject)
    ? [
      {key: 'participation', name: 'المشاركة والتفاعل', max: 10}, {key: 'homework', name: 'الواجبات', max: 10},
      {key: 'tasks', name: 'المهام الأدائية', max: 20}, {key: 'short', name: 'اختبارات قصيرة', max: 20},
      {key: 'final', name: 'اختبار نهاية الفصل', max: 40},
    ]
    : [
      {key: 'participation', name: 'المشاركة والتفاعل', max: 20}, {key: 'homework', name: 'الواجبات', max: 10},
      {key: 'tasks', name: 'المهام الأدائية', max: 30}, {key: 'applied', name: 'تقويم تحريري أو تطبيق عملي', max: 40},
    ];
}

const round2 = (n: number) => Math.round(n * 100) / 100;
export const sumMax = (items: GradeItem[]) => round2(items.reduce((n, i) => n + (Number(i.max) || 0), 0));

/** يحوّل المكتوب (بأرقام عربية أو إنجليزية) إلى رقم. فارغ = null، وغير مفهوم = NaN. */
export function parseScore(raw: string): number | null {
  const s = raw.replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 0x6f0)).replace(/[٫,،]/g, '.').trim();
  if (!s) return null;
  return /^(\d+\.?\d*|\.\d+)$/.test(s) ? round2(Number(s)) : NaN;
}

/** مجموع الطالب. complete = كل البنود مرصودة. */
export function totalOf(items: GradeItem[], scores: Record<string, number | null | undefined> | undefined): {sum: number; count: number; complete: boolean} {
  const got = items.map(i => scores?.[i.key]).filter((v): v is number => v != null && !Number.isNaN(v));
  return {sum: round2(got.reduce((a, b) => a + b, 0)), count: got.length, complete: items.length > 0 && got.length === items.length};
}

/** ما يدرّسه هذا الحساب: (فصل + مادة) من الإسناد أو الجدول المعتمد. */
export async function loadMyPairs(db: SupabaseClient, userId: string): Promise<Pair[]> {
  const [a, t] = await Promise.all([
    db.from('teacher_assignments').select('class_id,subject_id').eq('teacher_id', userId),
    db.from('timetable').select('class_id,subject_id').eq('teacher_id', userId),
  ]);
  if (a.error && t.error) throw new Error(a.error.message);
  const map = new Map<string, Pair>();
  for (const r of [...(a.data ?? []), ...(t.data ?? [])] as {class_id: string | null; subject_id: string | null}[]) {
    if (r.class_id && r.subject_id) map.set(`${r.class_id}|${r.subject_id}`, {classId: r.class_id, subjectId: r.subject_id});
  }
  return [...map.values()];
}

/** رسالة مفهومة: أخطاء القاعدة العربية كما هي، ونقص الملف يُذكر باسمه. */
export function gradeError(message: string, fallback: string): string {
  if (/could not find|does not exist|schema cache/i.test(message)) return 'هذه الميزة تحتاج تنفيذ ملف 056_grades.sql في Supabase مرة واحدة.';
  if (/failed to fetch|network|load failed/i.test(message)) return 'لا يوجد اتصال بالإنترنت. درجاتك باقية في الصفحة، اضغط «حفظ» عند رجوع الاتصال.';
  return /[\u0600-\u06FF]/.test(message) ? message : fallback;
}
