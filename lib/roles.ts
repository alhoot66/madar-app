// أدوار مدار: المدير والوكيل والمرشد الطلابي يدخلون واجهة الإدارة، والمعلم يدخل واجهة المعلم.
export type StaffRole = 'teacher' | 'deputy' | 'counselor';

/** مراحل الوكيل والمرشد الطلابي. تُحفظ في profiles.staff_stage، والفارغ يعني كل المراحل. */
export type StaffStage = 'ابتدائي' | 'متوسط' | 'ثانوي';
/** خيارات «نوع الحساب»: الدور، ومعه المرحلة للوكيل والمرشد. */
export type StaffChoice = StaffRole | `${'deputy' | 'counselor'}:${StaffStage}`;
export const STAFF_CHOICES: StaffChoice[] = [
  'teacher',
  'deputy', 'deputy:ابتدائي', 'deputy:متوسط', 'deputy:ثانوي',
  'counselor', 'counselor:ابتدائي', 'counselor:متوسط', 'counselor:ثانوي',
];

/** يفصل الخيار إلى الدور والمرحلة كما ترسلان إلى دالة إنشاء الحسابات. */
export function splitChoice(choice: StaffChoice): {role: StaffRole; stage?: StaffStage} {
  const [role, stage] = choice.split(':') as [StaffRole, StaffStage | undefined];
  return stage ? {role, stage} : {role};
}

export function isManager(role?: string | null): boolean {
  return role === 'admin' || role === 'deputy' || role === 'counselor';
}

/** اسم الدور كما يظهر للمستخدم. */
export function roleLabel(role: string | null | undefined, girls: boolean, stage?: string | null): string {
  if (role === 'admin') return girls ? 'مديرة' : 'مدير';
  if (role === 'deputy') return `${girls ? 'وكيلة' : 'وكيل'}${stage ? ` ${stage}` : ''}`;
  if (role === 'counselor' && stage) return `${girls ? 'موجهة' : 'مرشد'} ${stage}`;
  if (role === 'counselor') return girls ? 'موجهة طلابية' : 'مرشد طلابي';
  return girls ? 'معلمة' : 'معلم';
}

/** اسم الخيار في قائمة «نوع الحساب». */
export function choiceLabel(choice: StaffChoice, girls: boolean): string {
  const {role, stage} = splitChoice(choice);
  return roleLabel(role, girls, stage);
}

/** الصفحة الرئيسية لكل دور. */
export function homeFor(role?: string | null): '/principal' | '/teacher' {
  return isManager(role) ? '/principal' : '/teacher';
}
