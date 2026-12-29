// منهج التعليم العام: المراحل والصفوف والمواد، ومطابقة ما يكتبه المعلم أو اسم الفصل مع البنك.

export type StageId = 'primary' | 'intermediate' | 'secondary';

export const STAGES: {id: StageId; label: string}[] = [
  {id: 'primary', label: 'المرحلة الابتدائية'},
  {id: 'intermediate', label: 'المرحلة المتوسطة'},
  {id: 'secondary', label: 'المرحلة الثانوية'},
];

/** أسماء الصفوف كما في البنك: «الثالث المتوسط». */
export const GRADES: {name: string; stage: StageId; n: number}[] = [
  {name: 'الأول الابتدائي', stage: 'primary', n: 1},
  {name: 'الثاني الابتدائي', stage: 'primary', n: 2},
  {name: 'الثالث الابتدائي', stage: 'primary', n: 3},
  {name: 'الرابع الابتدائي', stage: 'primary', n: 4},
  {name: 'الخامس الابتدائي', stage: 'primary', n: 5},
  {name: 'السادس الابتدائي', stage: 'primary', n: 6},
  {name: 'الأول المتوسط', stage: 'intermediate', n: 7},
  {name: 'الثاني المتوسط', stage: 'intermediate', n: 8},
  {name: 'الثالث المتوسط', stage: 'intermediate', n: 9},
  {name: 'الأول الثانوي', stage: 'secondary', n: 10},
  {name: 'الثاني الثانوي', stage: 'secondary', n: 11},
  {name: 'الثالث الثانوي', stage: 'secondary', n: 12},
];

export const stageOf = (grade: string) => GRADES.find(g => g.name === canonicalGrade(grade))?.stage;
export const stageLabel = (id: StageId | undefined) => STAGES.find(s => s.id === id)?.label ?? '';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const fold = (s: string) => s
  .replace(/[٠-٩]/g, c => String(AR_DIGITS.indexOf(c)))
  .replace(/[أإآ]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .replace(/ـ/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

const ORDINALS: [RegExp, number][] = [
  [/الاول|اول|الحادي|حادي|\b1\b/, 1],
  [/الثاني|ثاني|\b2\b/, 2],
  [/الثالث|ثالث|\b3\b/, 3],
  [/الرابع|رابع|\b4\b/, 4],
  [/الخامس|خامس|\b5\b/, 5],
  [/السادس|سادس|\b6\b/, 6],
];

/** يحوّل «أول متوسط / 1» أو «1م» أو «عاشر» إلى اسم الصف في البنك. */
export function canonicalGrade(raw: string): string {
  const s = fold(raw.split('/')[0] ?? raw);
  if (!s) return '';
  const hit = GRADES.find(g => fold(g.name) === s);
  if (hit) return hit.name;

  let stage: StageId | '' = '';
  if (/ابتدائي|ابتدائيه/.test(s)) stage = 'primary';
  else if (/متوسط|متوسطه/.test(s)) stage = 'intermediate';
  else if (/ثانوي|ثانويه|مشتركه/.test(s)) stage = 'secondary';

  let n = 0;
  for (const [re, v] of ORDINALS) if (re.test(s)) { n = v; break; }
  if (!n) {
    const m = s.match(/\b(1[0-2]|[1-9])\b/);
    if (m) n = Number(m[1]);
  }
  // «عاشر» بلا مرحلة = أول ثانوي في الترقيم المتتابع.
  if (!stage && n >= 10) stage = 'secondary';
  if (stage === 'secondary' && n >= 1 && n <= 3) n = n + 9;
  if (stage === 'intermediate' && n >= 1 && n <= 3) n = n + 6;
  if (stage === 'primary' && n >= 1 && n <= 6) { /* n كما هو */ }
  if (!stage && n >= 1 && n <= 6) stage = 'primary';
  if (!stage && n >= 7 && n <= 9) stage = 'intermediate';
  return GRADES.find(g => g.n === n)?.name ?? raw.trim();
}

export const sameGrade = (a: string, b: string) => {
  const x = canonicalGrade(a), y = canonicalGrade(b);
  return !!x && !!y && x === y;
};

type SubjectCanon = {name: string; keys: string[]};

/** الاسم المعتمد في البنك، ومفاتيح المطابقة الأطول أولًا حتى لا تبتلع «لغة» العربي والإنجليزي. */
const SUBJECTS: SubjectCanon[] = [
  {name: 'الدراسات الإسلامية', keys: ['الدراسات الاسلاميه', 'القران الكريم والدراسات الاسلاميه', 'تربيه اسلاميه', 'اسلاميه', 'فقه', 'توحيد', 'حديث', 'تفسير', 'تجويد', 'قران']},
  {name: 'القرآن الكريم وتفسيره', keys: ['القران الكريم وتفسيره', 'قران وتفسير']},
  {name: 'الحديث', keys: ['الحديث']},
  {name: 'التوحيد', keys: ['التوحيد']},
  {name: 'الفقه', keys: ['الفقه']},
  {name: 'اللغة العربية', keys: ['اللغه العربيه', 'لغتي الخالده', 'لغتي', 'كفايات لغويه', 'عربي']},
  {name: 'الكفايات اللغوية', keys: ['الكفايات اللغويه']},
  {name: 'الدراسات الأدبية', keys: ['الدراسات الادبيه']},
  {name: 'اللغة الإنجليزية', keys: ['اللغه الانجليزيه', 'انجليزي', 'english', 'megagoal', 'mega goal', 'top goal', 'fly high']},
  {name: 'الرياضيات', keys: ['الرياضيات', 'رياضه', 'math']},
  {name: 'العلوم', keys: ['العلوم', 'علوم']},
  {name: 'الفيزياء', keys: ['الفيزياء', 'فيزياء']},
  {name: 'الكيمياء', keys: ['الكيمياء', 'كيمياء']},
  {name: 'الأحياء', keys: ['الاحياء', 'احياء']},
  {name: 'علم البيئة', keys: ['علم البيئه', 'بيئه']},
  {name: 'علوم الأرض والفضاء', keys: ['علوم الارض والفضاء', 'علوم الارض']},
  {name: 'الدراسات الاجتماعية', keys: ['الدراسات الاجتماعيه', 'اجتماعيات', 'تاريخ', 'جغرافيا', 'مواطنه']},
  {name: 'التاريخ', keys: ['التاريخ']},
  {name: 'الجغرافيا', keys: ['الجغرافيا']},
  {name: 'المهارات الرقمية', keys: ['المهارات الرقميه', 'حاسب', 'حاسوب']},
  {name: 'التقنية الرقمية', keys: ['التقنيه الرقميه']},
  {name: 'التفكير الناقد', keys: ['التفكير الناقد', 'ناقد']},
  {name: 'التربية الفنية', keys: ['التربيه الفنيه', 'فنون', 'فنيه']},
  {name: 'التربية البدنية', keys: ['التربيه البدنيه', 'التربيه الصحيه والبدنيه', 'بدنيه', 'لياقه']},
  {name: 'المهارات الحياتية', keys: ['المهارات الحياتيه', 'المهارات الحياتيه والاسرية', 'حياتيه', 'اسريه']},
  {name: 'المعرفة المالية', keys: ['المعرفه الماليه']},
];

export function canonicalSubject(raw: string): string {
  const s = fold(raw);
  if (!s) return '';
  const exact = SUBJECTS.find(x => fold(x.name) === s);
  if (exact) return exact.name;
  let best = '', bestLen = 0;
  for (const sub of SUBJECTS) {
    for (const k of sub.keys) {
      const key = fold(k);
      const partial = s.length >= 4 && key.length >= 4 && (s.includes(key) || key.includes(s));
      if ((s === key || partial) && key.length > bestLen) {
        best = sub.name; bestLen = key.length;
      }
    }
  }
  return best || raw.trim();
}

/** «إسلامية» تطابق «الدراسات الإسلامية»، و«الدراسات» وحدها لا تطابق الاجتماعيات والإسلامية معًا. */
export function sameSubject(a: string, b: string): boolean {
  const x = canonicalSubject(a), y = canonicalSubject(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const islam = new Set(['القرآن الكريم وتفسيره', 'الحديث', 'التوحيد', 'الفقه']);
  if ((x === 'الدراسات الإسلامية' && islam.has(y)) || (y === 'الدراسات الإسلامية' && islam.has(x))) return true;
  const arabic = new Set(['الكفايات اللغوية', 'الدراسات الأدبية']);
  if ((x === 'اللغة العربية' && arabic.has(y)) || (y === 'اللغة العربية' && arabic.has(x))) return true;
  const social = new Set(['التاريخ', 'الجغرافيا']);
  if ((x === 'الدراسات الاجتماعية' && social.has(y)) || (y === 'الدراسات الاجتماعية' && social.has(x))) return true;
  return (x === 'المهارات الرقمية' && y === 'التقنية الرقمية') || (x === 'التقنية الرقمية' && y === 'المهارات الرقمية');
}

export const REVIEW_NOTE = 'كُتب لمدار ويحتاج مراجعة معلم المادة قبل الاستخدام.';
