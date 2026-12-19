// ألوان مدار: الهوية الأساسية أخضر داكن وذهبي، ومدارس البنات موف.
export type SchoolType = 'boys' | 'girls' | 'mixed' | null | undefined;

export type Theme = {primary: string; primaryDark: string; accent: string; soft: string};

// الهوية الخضراء والذهبية (شعار البوصلة والمدار).
const madar: Theme = {primary: '#1b4843', primaryDark: '#0c2421', accent: '#e3cb8c', soft: '#edf2ee'};
const boys: Theme = madar;
const girls: Theme = {primary: '#76457a', primaryDark: '#55305a', accent: '#e3c6e6', soft: '#f3e8f4'};

export function themeFor(type: SchoolType): Theme {
  return type === 'girls' ? girls : boys;
}

// الواجهتان (المعلم، والمدير والوكيل) بنفس الهوية الخضراء والذهبية.
export const teacherTheme: Theme = boys;
export const principalTheme: Theme = madar;

export function themeForRole(role?: string | null): Theme {
  return role === 'admin' || role === 'deputy' ? principalTheme : teacherTheme;
}
