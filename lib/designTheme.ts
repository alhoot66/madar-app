// ألوان تصميم المستخدم (الدخول، لوحة الإدارة، القائمة الجانبية...) كمتغيرات CSS،
// تتبدل بحسب نوع المدرسة: البنين بألوان التصميم الأصلية، والبنات موف وأبيض.
// و.teacher-colors لصفحة «اتصل بنا» في برنامج المعلمين: أخضر مثل بقية صفحاته، والكحلي يبقى للإدارة.
export const DESIGN_CSS = `
:root{--d-side:#0b2c3d;--d-mid:#165c6b;--d-main:#0e7490;--d-hover:#0b5d73;--d-bg:#f1f5f9;--d-soft:#ecfeff}
html[data-school="girls"]{--d-side:#4a2353;--d-mid:#6a3a76;--d-main:#8a4f99;--d-hover:#6f3d7c;--d-bg:#faf5fb;--d-soft:#f5ecf8}
html:not([data-school="girls"]) .teacher-colors{--d-side:#0f6b4f;--d-main:#0f6b4f}
`;
const KEY = 'madar_school_type';

/** يطبّق نوع المدرسة على الصفحة ويحفظه لهذا الجهاز (ليظهر في صفحة الدخول أيضًا). */
export function applySchoolType(type: string | null | undefined) {
  if (typeof document === 'undefined') return;
  const v = type === 'girls' ? 'girls' : 'boys';
  document.documentElement.dataset.school = v;
  try { localStorage.setItem(KEY, v); } catch {}
}

/** سكربت صغير يعمل قبل رسم الصفحة حتى لا تظهر ألوان البنين لحظة عند البنات. */
export const DESIGN_BOOT = `try{if(localStorage.getItem('${KEY}')==='girls')document.documentElement.dataset.school='girls'}catch(e){}`;
