// ألوان مدار حسب نوع المدرسة: بنين = عنابي، بنات = موف.
export type SchoolType = 'boys' | 'girls' | 'mixed' | null | undefined;

export type Theme = {primary: string; primaryDark: string; accent: string; soft: string; bg: string; text: string};

const boys: Theme = {primary: '#8c1d40', primaryDark: '#4a0f24', accent: '#e8b4c4', soft: '#f8e8ed', bg: '#fbf5f7', text: '#8c1d40'};
const girls: Theme = {primary: '#76457a', primaryDark: '#55305a', accent: '#e3c6e6', soft: '#f3e8f4', bg: '#f8f3f9', text: '#55305a'};

export function themeFor(type: SchoolType): Theme {
  return type === 'girls' ? girls : boys;
}
