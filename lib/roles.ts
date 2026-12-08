// أدوار مدار: المدير والوكيل يدخلان واجهة الإدارة، والمعلم يدخل واجهة المعلم.
export function isManager(role?: string | null): boolean {
  return role === 'admin' || role === 'deputy';
}

/** الصفحة الرئيسية لكل دور. */
export function homeFor(role?: string | null): '/principal' | '/teacher' {
  return isManager(role) ? '/principal' : '/teacher';
}
