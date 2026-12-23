// ألوان مدار: الهوية الأساسية أخضر داكن وذهبي، ومدارس البنات موف.
export type SchoolType = 'boys' | 'girls' | 'mixed' | null | undefined;

export type Theme = {primary: string; primaryDark: string; accent: string; soft: string};

// قرار المستخدم (2026-12-20): البنين أخضر وأزرق فاتح مثل شعار الوزارة، والبنات موف وأبيض.
const boys: Theme = {primary: '#0f6b4f', primaryDark: '#09432f', accent: '#7cc9e8', soft: '#eef7f6'};
const madar: Theme = boys;
const girls: Theme = {primary: '#8a4f99', primaryDark: '#5e3268', accent: '#dcc3e4', soft: '#ffffff'};

export function themeFor(type: SchoolType): Theme {
  return type === 'girls' ? girls : boys;
}

// الواجهتان (المعلم، والمدير والوكيل) بنفس الهوية الخضراء والذهبية.
export const teacherTheme: Theme = boys;
export const principalTheme: Theme = madar;

export function themeForRole(role?: string | null): Theme {
  return role === 'admin' || role === 'deputy' || role === 'counselor' ? principalTheme : teacherTheme;
}
