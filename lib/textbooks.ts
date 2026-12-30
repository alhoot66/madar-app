// فهرس الكتب الدراسية للتعليم العام: المرحلة ← الصف ← الفصل ← المادة.
// حدّث هذا الملف كل فصل دراسي:
//   1) راجع المواد في دليل الخطط الدراسية على صفحة الوزارة (STUDY_PLANS_URL).
//   2) عدّل أسماء المواد أو الصفوف هنا فقط؛ الواجهة تقرأ هذا الملف.
//   3) لا تضع ملفات PDF للكتب في المستودع: الكتب محفوظة الحقوق، والمصدر الرسمي هو بوابة عين.
//
// الروابط الرسمية المؤكدة (لا تخترع مسارًا لكل كتاب):
//   - صفحة الخطط الدراسية في موقع وزارة التعليم توجّه إلى فهرس عين:
//     https://www.moe.gov.sa/ar/education/general-education/study-plans
//     والرابط المستخدم هناك: IEN_CATALOG_URL
//   - خدمة «مقرراتي» في دليل خدمات الوزارة تذكر منصة مدرستي ونظام عين.
//   - صفحة تطبيقات الوزارة تذكر منصة مدرستي: MADRASATI_URL
// بوابة عين تطبيق داخل الصفحة، ولم يتأكد رابط ثابت لكل كتاب أو لكل صف.
// لذلك يفتح كل صف فهرس عين الرسمي، ويختار المعلم المرحلة والصف والفصل والمادة هناك.

import {stageKey, type Stage} from './violations';
import {gradeOf} from './books';
import {currentYearTerm} from './grades';

export const CATALOG_YEAR = '1448';
export const STUDY_PLANS_URL = 'https://www.moe.gov.sa/ar/education/general-education/study-plans';
export const STUDY_PLANS_PDF = 'https://www.moe.gov.sa/media/uploads/dd/dd9025f42a453285c54fba38480916b20e19bb2d5da658a7fa8231100f5cabae.pdf';
export const IEN_HOME_URL = 'https://www.ien.edu.sa/';
/** فهرس المقررات كما نشرته صفحة الخطط الدراسية في موقع وزارة التعليم. */
export const IEN_CATALOG_URL = 'https://www.ien.edu.sa/Home/Dashbord';
export const MOE_COURSES_URL = 'https://www.moe.gov.sa/ar/services/unified-services-guide/courses';
export const MADRASATI_URL = 'https://schools.madrasati.sa/';

export const CATALOG_NOTE =
  'لا يتوفر رابط رسمي ثابت لكل كتاب على حدة. الزر يفتح فهرس عين الرسمي الذي نشرته وزارة التعليم، ومنه تختار المرحلة والصف والفصل والمادة ثم تحمّل الكتاب.';

export type TermId = 1 | 2 | 3;
export const TERMS: {id: TermId; label: string; short: string}[] = [
  {id: 1, label: 'الفصل الدراسي الأول', short: 'الأول'},
  {id: 2, label: 'الفصل الدراسي الثاني', short: 'الثاني'},
  {id: 3, label: 'الفصل الدراسي الثالث', short: 'الثالث'},
];

export type TrackId = 'عام' | 'حاسب' | 'صحة' | 'أعمال' | 'شرعي';
export const TRACKS: {id: TrackId; label: string}[] = [
  {id: 'عام', label: 'المسار العام'},
  {id: 'حاسب', label: 'حاسب وهندسة'},
  {id: 'صحة', label: 'صحة وحياة'},
  {id: 'أعمال', label: 'إدارة أعمال'},
  {id: 'شرعي', label: 'شرعي'},
];

export type SubjectBook = {id: string; name: string; aliases: string[]};
export type Grade = {id: string; stage: Stage; name: string; tracks?: boolean; subjects: SubjectBook[] | Record<TrackId, SubjectBook[]>};

const sub = (id: string, name: string, aliases: string[] = []): SubjectBook => ({id, name, aliases: [name, ...aliases]});

const ELEM_LOW: SubjectBook[] = [
  sub('quran', 'القرآن الكريم والدراسات الإسلامية', ['قرآن', 'دراسات إسلامية', 'إسلامية', 'توحيد', 'فقه', 'حديث']),
  sub('arabic', 'اللغة العربية', ['لغتي', 'عربي', 'كفايات لغوية']),
  sub('math', 'الرياضيات', ['رياضيات', 'حساب']),
  sub('science', 'العلوم', ['علوم']),
  sub('english', 'اللغة الإنجليزية', ['إنجليزي', 'انجليزي', 'english', 'we can', 'get ready']),
  sub('art', 'التربية الفنية', ['فنية', 'art']),
  sub('pe', 'التربية البدنية والدفاع عن النفس', ['بدنية', 'رياضة', 'دفاع عن النفس']),
  sub('life', 'المهارات الحياتية والأسرية', ['حياتية', 'أسرية']),
];

const ELEM_HIGH: SubjectBook[] = [
  sub('quran', 'القرآن الكريم والدراسات الإسلامية', ['قرآن', 'دراسات إسلامية', 'إسلامية', 'تجويد', 'تلاوة']),
  sub('arabic', 'اللغة العربية', ['لغتي', 'عربي']),
  sub('social', 'الدراسات الاجتماعية', ['اجتماعيات', 'اجتماعية']),
  sub('math', 'الرياضيات', ['رياضيات']),
  sub('science', 'العلوم', ['علوم']),
  sub('english', 'اللغة الإنجليزية', ['إنجليزي', 'انجليزي', 'english']),
  sub('digital', 'المهارات الرقمية', ['رقمية', 'حاسب']),
  sub('art', 'التربية الفنية', ['فنية']),
  sub('pe', 'التربية البدنية والدفاع عن النفس', ['بدنية', 'رياضة']),
  sub('life', 'المهارات الحياتية والأسرية', ['حياتية', 'أسرية']),
];

const MID: SubjectBook[] = [
  sub('quran', 'القرآن الكريم والدراسات الإسلامية', ['قرآن', 'دراسات إسلامية', 'إسلامية', 'تجويد']),
  sub('arabic', 'اللغة العربية', ['لغتي', 'عربي']),
  sub('social', 'الدراسات الاجتماعية', ['اجتماعيات', 'اجتماعية']),
  sub('math', 'الرياضيات', ['رياضيات']),
  sub('science', 'العلوم', ['علوم']),
  sub('english', 'اللغة الإنجليزية', ['إنجليزي', 'انجليزي', 'english']),
  sub('digital', 'المهارات الرقمية', ['رقمية', 'حاسب']),
  sub('art', 'التربية الفنية', ['فنية']),
  sub('pe', 'التربية البدنية والدفاع عن النفس', ['بدنية', 'رياضة']),
  sub('life', 'المهارات الحياتية والأسرية', ['حياتية', 'أسرية']),
];

const MID3: SubjectBook[] = [...MID, sub('think', 'التفكير الناقد', ['تفكير ناقد', 'ناقد'])];

const SEC1: SubjectBook[] = [
  sub('math1', 'الرياضيات 1', ['رياضيات']),
  sub('chem1', 'الكيمياء 1', ['كيمياء']),
  sub('quran', 'القرآن الكريم وتفسيره', ['قرآن', 'تفسير']),
  sub('social', 'الدراسات الاجتماعية', ['اجتماعيات']),
  sub('pe1', 'التربية الصحية والبدنية 1', ['بدنية', 'صحية']),
  sub('eng1', 'اللغة الإنجليزية 1', ['إنجليزي', 'انجليزي', 'english']),
  sub('phy1', 'الفيزياء 1', ['فيزياء']),
  sub('hadith1', 'الحديث 1', ['حديث']),
  sub('finance', 'المعرفة المالية', ['مالية']),
  sub('career', 'التربية المهنية', ['مهنية']),
  sub('bio1', 'الأحياء 1', ['أحياء']),
  sub('eco', 'علم البيئة', ['بيئة']),
  sub('lang1', 'الكفايات اللغوية 1', ['كفايات', 'عربي', 'لغة عربية']),
  sub('tech1', 'التقنية الرقمية 1', ['تقنية', 'رقمية', 'حاسب']),
  sub('think', 'التفكير الناقد', ['تفكير ناقد']),
];

const SEC2: Record<TrackId, SubjectBook[]> = {
  عام: [
    sub('math2', 'الرياضيات 2', ['رياضيات']), sub('eng2', 'اللغة الإنجليزية 2', ['إنجليزي', 'english']),
    sub('chem2', 'الكيمياء 2', ['كيمياء']), sub('bio2', 'الأحياء 2', ['أحياء']), sub('phy2', 'الفيزياء 2', ['فيزياء']),
    sub('tawhid1', 'التوحيد 1', ['توحيد']), sub('lang2', 'الكفايات اللغوية 2', ['كفايات', 'عربي']),
    sub('tech2', 'التقنية الرقمية 2', ['تقنية', 'رقمية']), sub('history', 'التاريخ', ['تاريخ']),
    sub('arts', 'الفنون', ['فنون']), sub('fit', 'اللياقة والثقافة الصحية', ['لياقة', 'صحية']),
  ],
  حاسب: [
    sub('math2', 'الرياضيات 2', ['رياضيات']), sub('eng2', 'اللغة الإنجليزية 2', ['إنجليزي', 'english']),
    sub('chem2', 'الكيمياء 2', ['كيمياء']), sub('bio2', 'الأحياء 2', ['أحياء']), sub('phy2', 'الفيزياء 2', ['فيزياء']),
    sub('tawhid1', 'التوحيد 1', ['توحيد']), sub('lang2', 'الكفايات اللغوية 2', ['كفايات', 'عربي']),
    sub('iot', 'إنترنت الأشياء', ['إنترنت الأشياء']), sub('data', 'علم البيانات', ['بيانات']),
    sub('engn', 'الهندسة', ['هندسة']), sub('fit', 'اللياقة والثقافة الصحية', ['لياقة']),
  ],
  صحة: [
    sub('math2', 'الرياضيات 2', ['رياضيات']), sub('eng2', 'اللغة الإنجليزية 2', ['إنجليزي', 'english']),
    sub('chem2', 'الكيمياء 2', ['كيمياء']), sub('bio2', 'الأحياء 2', ['أحياء']), sub('phy2', 'الفيزياء 2', ['فيزياء']),
    sub('tawhid1', 'التوحيد 1', ['توحيد']), sub('lang2', 'الكفايات اللغوية 2', ['كفايات', 'عربي']),
    sub('tech2', 'التقنية الرقمية 2', ['تقنية']), sub('health', 'مبادئ العلوم الصحية', ['صحية']),
    sub('fit', 'اللياقة والثقافة الصحية', ['لياقة']),
  ],
  أعمال: [
    sub('eng2', 'اللغة الإنجليزية 2', ['إنجليزي', 'english']), sub('decide', 'صناعة القرار في الأعمال', ['قرار']),
    sub('biz', 'مقدمة في الأعمال', ['أعمال']), sub('fin', 'الإدارة المالية', ['مالية']),
    sub('econ', 'مبادئ الاقتصاد', ['اقتصاد']), sub('tawhid1', 'التوحيد 1', ['توحيد']),
    sub('tafseer1', 'التفسير 1', ['تفسير']), sub('lang2', 'الكفايات اللغوية 2', ['كفايات', 'عربي']),
    sub('ling', 'الدراسات اللغوية', ['لغوية']), sub('tech2', 'التقنية الرقمية 2', ['تقنية']),
    sub('history', 'التاريخ', ['تاريخ']), sub('arts', 'الفنون', ['فنون']), sub('fit', 'اللياقة والثقافة الصحية', ['لياقة']),
  ],
  شرعي: [
    sub('quran1', 'القرآن الكريم 1', ['قرآن']), sub('eng2', 'اللغة الإنجليزية 2', ['إنجليزي', 'english']),
    sub('tawhid1', 'التوحيد 1', ['توحيد']), sub('tawhid2', 'التوحيد 2', ['توحيد']),
    sub('tafseer1', 'التفسير 1', ['تفسير']), sub('hadith2', 'الحديث 2', ['حديث']),
    sub('ulum', 'علوم القرآن', ['علوم القرآن']), sub('qiraat1', 'القراءات 1', ['قراءات']),
    sub('qiraat2', 'القراءات 2', ['قراءات']), sub('lang2', 'الكفايات اللغوية 2', ['كفايات', 'عربي']),
    sub('ling', 'الدراسات اللغوية', ['لغوية']), sub('tech2', 'التقنية الرقمية 2', ['تقنية']),
    sub('history', 'التاريخ', ['تاريخ']), sub('arts', 'الفنون', ['فنون']), sub('fit', 'اللياقة والثقافة الصحية', ['لياقة']),
  ],
};

const SEC3: Record<TrackId, SubjectBook[]> = {
  عام: [
    sub('math3', 'الرياضيات 3', ['رياضيات']), sub('eng3', 'اللغة الإنجليزية 3', ['إنجليزي', 'english']),
    sub('phy3', 'الفيزياء 3', ['فيزياء']), sub('chem3', 'الكيمياء 3', ['كيمياء']),
    sub('earth', 'علوم الأرض والفضاء', ['أرض', 'فضاء']), sub('fiqh1', 'الفقه 1', ['فقه']),
    sub('lit', 'الدراسات الأدبية', ['أدبية']), sub('psych', 'الدراسات النفسية والاجتماعية', ['نفسية']),
    sub('tech3', 'التقنية الرقمية 3', ['تقنية']), sub('citizen', 'المواطنة الرقمية', ['مواطنة']),
    sub('geo', 'الجغرافيا', ['جغرافيا']), sub('life', 'المهارات الحياتية', ['حياتية']),
    sub('pe2', 'التربية الصحية والبدنية 2', ['بدنية']), sub('research', 'البحث ومصادر المعلومات', ['بحث']),
  ],
  حاسب: [
    sub('math3', 'الرياضيات 3', ['رياضيات']), sub('eng3', 'اللغة الإنجليزية 3', ['إنجليزي', 'english']),
    sub('phy3', 'الفيزياء 3', ['فيزياء']), sub('chem3', 'الكيمياء 3', ['كيمياء']),
    sub('earth', 'علوم الأرض والفضاء', ['أرض']), sub('fiqh1', 'الفقه 1', ['فقه']),
    sub('lit', 'الدراسات الأدبية', ['أدبية']), sub('ai', 'الذكاء الاصطناعي', ['ذكاء']),
    sub('cyber', 'الأمن السيبراني', ['سيبراني']), sub('se', 'هندسة البرمجيات', ['برمجيات']),
    sub('design', 'التصميم الهندسي', ['تصميم']), sub('life', 'المهارات الحياتية', ['حياتية']),
    sub('pe2', 'التربية الصحية والبدنية 2', ['بدنية']), sub('research', 'البحث ومصادر المعلومات', ['بحث']),
    sub('project', 'مشروع التخرج', ['تخرج']),
  ],
  صحة: [
    sub('math3', 'الرياضيات 3', ['رياضيات']), sub('eng3', 'اللغة الإنجليزية 3', ['إنجليزي', 'english']),
    sub('phy3', 'الفيزياء 3', ['فيزياء']), sub('chem3', 'الكيمياء 3', ['كيمياء']),
    sub('earth', 'علوم الأرض والفضاء', ['أرض']), sub('fiqh1', 'الفقه 1', ['فقه']),
    sub('lit', 'الدراسات الأدبية', ['أدبية']), sub('care', 'الرعاية الصحية', ['رعاية']),
    sub('stat', 'الإحصاء', ['إحصاء']), sub('body', 'أنظمة جسم الإنسان', ['جسم']),
    sub('life', 'المهارات الحياتية', ['حياتية']), sub('pe2', 'التربية الصحية والبدنية 2', ['بدنية']),
    sub('research', 'البحث ومصادر المعلومات', ['بحث']), sub('project', 'مشروع التخرج', ['تخرج']),
  ],
  أعمال: [
    sub('eng3', 'اللغة الإنجليزية 3', ['إنجليزي', 'english']), sub('fiqh1', 'الفقه 1', ['فقه']),
    sub('lit', 'الدراسات الأدبية', ['أدبية']), sub('psych', 'الدراسات النفسية والاجتماعية', ['نفسية']),
    sub('rhetoric', 'الدراسات البلاغية والنقدية', ['بلاغة']), sub('office', 'السكرتارية والإدارة المكتبية', ['سكرتارية']),
    sub('law', 'مبادئ القانون', ['قانون']), sub('lawapp', 'تطبيقات في القانون', ['قانون']),
    sub('events', 'إدارة الفعاليات', ['فعاليات']), sub('mgmt', 'مبادئ الإدارة', ['إدارة']),
    sub('market', 'تخطيط الحملات التسويقية', ['تسويق']), sub('stat', 'الإحصاء', ['إحصاء']),
    sub('geo', 'الجغرافيا', ['جغرافيا']), sub('citizen', 'المواطنة الرقمية', ['مواطنة']),
    sub('life', 'المهارات الحياتية', ['حياتية']), sub('pe2', 'التربية الصحية والبدنية 2', ['بدنية']),
    sub('research', 'البحث ومصادر المعلومات', ['بحث']), sub('project', 'مشروع التخرج', ['تخرج']),
  ],
  شرعي: [
    sub('quran2', 'القرآن الكريم 2', ['قرآن']), sub('eng3', 'اللغة الإنجليزية 3', ['إنجليزي', 'english']),
    sub('fiqh1', 'الفقه 1', ['فقه']), sub('fiqh2', 'الفقه 2', ['فقه']), sub('usul', 'أصول الفقه', ['أصول']),
    sub('mustalah', 'مصطلح الحديث', ['مصطلح']), sub('faraid', 'الفرائض', ['فرائض']),
    sub('tafseer2', 'التفسير 2', ['تفسير']), sub('law', 'مبادئ القانون', ['قانون']),
    sub('lawapp', 'تطبيقات في القانون', ['قانون']), sub('lit', 'الدراسات الأدبية', ['أدبية']),
    sub('psych', 'الدراسات النفسية والاجتماعية', ['نفسية']), sub('rhetoric', 'الدراسات البلاغية والنقدية', ['بلاغة']),
    sub('geo', 'الجغرافيا', ['جغرافيا']), sub('citizen', 'المواطنة الرقمية', ['مواطنة']),
    sub('life', 'المهارات الحياتية', ['حياتية']), sub('pe2', 'التربية الصحية والبدنية 2', ['بدنية']),
    sub('research', 'البحث ومصادر المعلومات', ['بحث']), sub('project', 'مشروع التخرج', ['تخرج']),
  ],
};

export const GRADES: Grade[] = [
  {id: 'e1', stage: 'ابتدائي', name: 'الأول الابتدائي', subjects: ELEM_LOW},
  {id: 'e2', stage: 'ابتدائي', name: 'الثاني الابتدائي', subjects: ELEM_LOW},
  {id: 'e3', stage: 'ابتدائي', name: 'الثالث الابتدائي', subjects: ELEM_LOW},
  {id: 'e4', stage: 'ابتدائي', name: 'الرابع الابتدائي', subjects: ELEM_HIGH},
  {id: 'e5', stage: 'ابتدائي', name: 'الخامس الابتدائي', subjects: ELEM_HIGH},
  {id: 'e6', stage: 'ابتدائي', name: 'السادس الابتدائي', subjects: ELEM_HIGH},
  {id: 'm1', stage: 'متوسط', name: 'الأول المتوسط', subjects: MID},
  {id: 'm2', stage: 'متوسط', name: 'الثاني المتوسط', subjects: MID},
  {id: 'm3', stage: 'متوسط', name: 'الثالث المتوسط', subjects: MID3},
  {id: 's1', stage: 'ثانوي', name: 'الأول الثانوي', subjects: SEC1},
  {id: 's2', stage: 'ثانوي', name: 'الثاني الثانوي', tracks: true, subjects: SEC2},
  {id: 's3', stage: 'ثانوي', name: 'الثالث الثانوي', tracks: true, subjects: SEC3},
];

export const STAGE_LABEL: Record<Stage, string> = {ابتدائي: 'المرحلة الابتدائية', متوسط: 'المرحلة المتوسطة', ثانوي: 'المرحلة الثانوية'};

export const gradesOf = (stage: Stage) => GRADES.filter(g => g.stage === stage);

export function subjectsOf(grade: Grade, track: TrackId = 'عام'): SubjectBook[] {
  return Array.isArray(grade.subjects) ? grade.subjects : grade.subjects[track] ?? grade.subjects['عام'];
}

const ORDINALS: [string, number][] = [
  ['الأول', 1], ['الاول', 1], ['أول', 1], ['اول', 1], ['1', 1],
  ['الثاني', 2], ['ثاني', 2], ['2', 2],
  ['الثالث', 3], ['ثالث', 3], ['3', 3],
  ['الرابع', 4], ['رابع', 4], ['4', 4],
  ['الخامس', 5], ['خامس', 5], ['5', 5],
  ['السادس', 6], ['سادس', 6], ['6', 6],
];

/** يستنتج صف الفهرس من اسم الفصل ومرحلته، مثل «الثالث المتوسط / أ». */
export function matchGrade(className: string, classStage?: string | null): Grade | null {
  const text = `${gradeOf(className)} ${classStage ?? ''}`;
  const stage = /ثانوي|مشترك/.test(text) ? 'ثانوي' : /متوسط/.test(text) ? 'متوسط' : /ابتدائ/.test(text) ? 'ابتدائي' : stageKey(classStage);
  const n = ORDINALS.find(([w]) => text.includes(w))?.[1];
  if (!n) return GRADES.find(g => g.stage === stage) ?? null;
  if (stage === 'ابتدائي') return GRADES.find(g => g.id === `e${n}`) ?? null;
  if (stage === 'متوسط') return GRADES.find(g => g.id === `m${Math.min(n, 3)}`) ?? null;
  return GRADES.find(g => g.id === `s${Math.min(n, 3)}`) ?? null;
}

const norm = (s: string) => s.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();

/** يطابق اسم مادة المدرسة مع مادة الفهرس، ويقدّم التطابق الأطول حتى لا تلتبس «العلوم» مع «علوم القرآن». */
export function matchSubject(subjects: SubjectBook[], subjectName: string): SubjectBook | null {
  const q = norm(subjectName);
  if (!q) return null;
  let best: SubjectBook | null = null, score = 0;
  for (const s of subjects) for (const a of s.aliases) {
    const n = norm(a);
    if (!n) continue;
    const hit = q === n ? n.length + 20 : q.includes(n) || n.includes(q) ? n.length : 0;
    if (hit > score) { best = s; score = hit; }
  }
  return best;
}

export function catalogId(gradeId: string, term: TermId, subjectId: string, track?: TrackId) {
  return [gradeId, term, track ?? '', subjectId].join('|');
}

/** الفصل الدراسي الحالي وفق تقويم العام بثلاثة فصول: الأول من أغسطس، والثاني من ديسمبر، والثالث من مارس. */
/** الفصل الحالي نفسه المستخدم في الدرجات والاختبارات، حتى لا يختلف قسم عن آخر. */
export function currentTerm(d = new Date()): TermId {
  return currentYearTerm(d).term === 1 ? 1 : 2;
}
