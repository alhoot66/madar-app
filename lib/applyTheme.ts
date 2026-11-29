import {themeFor, type SchoolType} from './theme';

const KEY = 'madar_school_type';

/** يطبّق ألوان المدرسة على الصفحة كلها: الخلفية والنص وشريط المتصفح، ويحفظها لتظهر من أول لحظة. */
export function applyTheme(type: SchoolType) {
  if (typeof document === 'undefined') return;
  const t = themeFor(type);
  document.body.style.background = t.bg;
  document.body.style.color = t.text;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t.primary);
  try { localStorage.setItem(KEY, type === 'girls' ? 'girls' : 'boys'); } catch {}
}

/** نص صغير يُشغَّل قبل أول رسم لتفادي وميض الأزرق في مدارس البنات. */
export const EARLY_THEME_SCRIPT = `try{if(localStorage.getItem('${KEY}')==='girls'){document.body.style.background='${themeFor('girls').bg}';document.body.style.color='${themeFor('girls').text}';var m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute('content','${themeFor('girls').primary}')}}catch(e){}`;
