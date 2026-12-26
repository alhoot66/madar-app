import {IS_TEACHER_APP} from './variant';

// أدوار مدار: المدير والوكيل والمرشد الطلابي يدخلون واجهة الإدارة، والمعلم يدخل واجهة المعلم.
export type StaffRole = 'teacher' | 'deputy' | 'counselor';

/** مراحل الوكيل والمرشد الطلابي. تُحفظ في profiles.staff_stage، والفارغ يعني كل المراحل. */
export type StaffStage = 'ابتدائي' | 'متوسط' | 'ثانوي';
/** اختصاص الوكيل: شؤون الطلاب، أو شؤون المعلمين، أو الشؤون المدرسية والتعليمية (school). يُحفظ في profiles.staff_duty، والفارغ يعني وكيلًا عامًا. */
export type DeputyDuty = 'students' | 'teachers' | 'school';
/** خيارات «نوع الحساب»: الدور، ومعه المرحلة للوكيل والمرشد، أو الاختصاص للوكيل. */
export type StaffChoice = StaffRole | `${'deputy' | 'counselor'}:${StaffStage}` | `deputy:${DeputyDuty}`;
export const STAFF_CHOICES: StaffChoice[] = [
  'teacher',
  'deputy', 'deputy:ابتدائي', 'deputy:متوسط', 'deputy:ثانوي', 'deputy:students', 'deputy:teachers', 'deputy:school',
  'counselor', 'counselor:ابتدائي', 'counselor:متوسط', 'counselor:ثانوي',
];

/** يفصل الخيار إلى الدور والمرحلة أو الاختصاص كما ترسل إلى دالة إنشاء الحسابات. */
export function splitChoice(choice: StaffChoice): {role: StaffRole; stage?: StaffStage; duty?: DeputyDuty} {
  const [role, extra] = choice.split(':') as [StaffRole, StaffStage | DeputyDuty | undefined];
  if (extra === 'students' || extra === 'teachers' || extra === 'school') return {role, duty: extra};
  return extra ? {role, stage: extra} : {role};
}

export function isManager(role?: string | null): boolean {
  return role === 'admin' || role === 'deputy' || role === 'counselor';
}

/** إدارة مدرسة حقيقية. المعلم بلا مدرسة دوره admin في مساحته، لكنه ليس مدير مدرسة. */
export function isSchoolManager(role?: string | null, solo?: boolean): boolean {
  return isManager(role) && !solo;
}

/** اسم الدور كما يظهر للمستخدم. */
export function roleLabel(role: string | null | undefined, girls: boolean, stage?: string | null, duty?: string | null): string {
  if (role === 'admin') return girls ? 'مديرة' : 'مدير';
  if (role === 'deputy' && duty === 'students') return girls ? 'وكيلة شؤون الطالبات' : 'وكيل شؤون الطلاب';
  if (role === 'deputy' && duty === 'teachers') return girls ? 'وكيلة شؤون المعلمات' : 'وكيل شؤون المعلمين';
  if (role === 'deputy' && duty === 'school') return `${girls ? 'وكيلة' : 'وكيل'} الشؤون المدرسية والتعليمية`;
  if (role === 'deputy') return `${girls ? 'وكيلة' : 'وكيل'}${stage ? ` ${stage}` : ''}`;
  if (role === 'counselor' && stage) return `${girls ? 'موجهة' : 'مرشد'} ${stage}`;
  if (role === 'counselor') return girls ? 'موجهة طلابية' : 'مرشد طلابي';
  return girls ? 'معلمة' : 'معلم';
}

/** اسم الخيار في قائمة «نوع الحساب». */
export function choiceLabel(choice: StaffChoice, girls: boolean): string {
  const {role, stage, duty} = splitChoice(choice);
  return roleLabel(role, girls, stage, duty);
}

/** الصفحة الرئيسية لكل دور. المعلم بلا مدرسة (solo، ملف 061) صاحب مساحته، لكن واجهته واجهة المعلم. */
export function homeFor(role?: string | null, solo?: boolean): '/principal' | '/teacher' {
  return isSchoolManager(role, solo) ? '/principal' : '/teacher';
}

/**
 * وجهة «العودة إلى لوحة التحكم» داخل البرنامج الحالي.
 * «مدار للمعلمين» يعيد دائمًا إلى واجهة المعلم، بلا المرور على /dashboard.
 */
export function appHome(role?: string | null, solo?: boolean): '/principal' | '/teacher' {
  return IS_TEACHER_APP ? '/teacher' : homeFor(role, solo);
}
