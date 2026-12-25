// رابط المدرسة للمعلمين: https://.../s#<المفتاح>
// المفتاح بعد # حتى لا يصل إلى سجلات الخادم. يُحفظ على جوال المعلم ليعود به لو انتهت جلسته.
import {ADMIN_WEB, TEACHER_WEB} from './variant';

const KEY = 'madar_school_link';

export const buildSchoolLink = (token: string) => `${TEACHER_WEB}/s#${token}`;
/** رابط الوكلاء والمرشدين: موقع الإدارة، بمفتاح مختلف عن مفتاح المعلمين (ملف 054). */
export const buildStaffLink = (token: string) => `${ADMIN_WEB}/s#${token}`;

export function readSchoolLink(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

/** المفتاح من العنوان إن وُجد (ويُحفظ)، وإلا المحفوظ على الجهاز. */
export function takeSchoolLink(): string | null {
  const t = window.location.hash.slice(1);
  if (!/^[0-9a-f]{32}$/.test(t)) return readSchoolLink();
  try { localStorage.setItem(KEY, t); } catch {}
  return t;
}

/** رسالة خطأ مفهومة لدوال الرابط. */
export function linkError(e: {message?: string; code?: string} | null | undefined): string {
  const m = e?.message ?? '';
  if (/anonymous/i.test(m)) return 'الدخول بالاسم غير مفعّل بعد في إعدادات النظام. أخبر إدارة المدرسة.';
  if (/rate limit|too many/i.test(m)) return 'دخل عدد كبير في وقت واحد. انتظر قليلًا ثم حاول مرة أخرى.';
  if (/fetch|network/i.test(m)) return 'تعذر الاتصال. تأكد من الإنترنت ثم حاول مرة أخرى.';
  if (/[\u0600-\u06FF]/.test(m)) return m;
  return 'حدث خطأ. حاول مرة أخرى.';
}
