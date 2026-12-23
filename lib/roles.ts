// أدوار مدار: المدير والوكيل والمرشد الطلابي يدخلون واجهة الإدارة، والمعلم يدخل واجهة المعلم.
export type StaffRole = 'teacher' | 'deputy' | 'counselor';
export const STAFF_ROLES: StaffRole[] = ['teacher', 'deputy', 'counselor'];

export function isManager(role?: string | null): boolean {
  return role === 'admin' || role === 'deputy' || role === 'counselor';
}

/** اسم الدور كما يظهر للمستخدم. */
export function roleLabel(role: string | null | undefined, girls: boolean): string {
  if (role === 'admin') return girls ? 'مديرة' : 'مدير';
  if (role === 'deputy') return girls ? 'وكيلة' : 'وكيل';
  if (role === 'counselor') return girls ? 'موجهة طلابية' : 'مرشد طلابي';
  return girls ? 'معلمة' : 'معلم';
}

/** الصفحة الرئيسية لكل دور. */
export function homeFor(role?: string | null): '/principal' | '/teacher' {
  return isManager(role) ? '/principal' : '/teacher';
}
