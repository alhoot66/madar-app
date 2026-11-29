// ألوان مدار حسب نوع المدرسة: بنين = أزرق، بنات = موف.
export type SchoolType = 'boys' | 'girls' | 'mixed' | null | undefined;

// header/day: ألوان رأس جدول الحصص (البنات: عنابي للحصص وموف للأيام).
export type Theme = {primary: string; primaryDark: string; accent: string; soft: string; header: string; day: string};

const boys: Theme = {primary: '#173f68', primaryDark: '#0f2c49', accent: '#8bd3d0', soft: '#e3eef8', header: '#2f6190', day: '#173f68'};
const girls: Theme = {primary: '#76457a', primaryDark: '#55305a', accent: '#e3c6e6', soft: '#f3e8f4', header: '#7b1e3a', day: '#76457a'};

export function themeFor(type: SchoolType): Theme {
  return type === 'girls' ? girls : boys;
}
