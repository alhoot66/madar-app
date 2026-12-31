// تاريخ اليوم بصيغة yyyy-mm-dd حسب توقيت جهاز المستخدم (وليس UTC)، حتى لا ينزاح اليوم قبل الفجر.
export function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const monthLocal = () => todayLocal().slice(0, 7);

export const STATUS_LABEL: Record<string, string> = {present: 'حاضر', absent: 'غائب', late: 'متأخر', excused: 'بعذر'};

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** تاريخ قبل n يوم بصيغة yyyy-mm-dd. */
export function daysAgo(n: number): string {
  const d = new Date(); d.setDate(d.getDate() - n); return iso(d);
}
/** بداية العام الدراسي (1 أغسطس). */
export function schoolYearStart(): string {
  const d = new Date();
  return `${d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1}-08-01`;
}
/** آخر n أيام دراسية (الأحد–الخميس) من الأقدم إلى الأحدث، وفيها اليوم إن كان دراسيًا. */
export function lastSchoolDays(n: number): string[] {
  const out: string[] = [];
  for (const d = new Date(); out.length < n; d.setDate(d.getDate() - 1)) if (d.getDay() <= 4) out.unshift(iso(d));
  return out;
}
/** أول يوم في الأسبوع الدراسي الحالي (الأحد). */
export function weekStart(): string {
  const d = new Date(); d.setDate(d.getDate() - d.getDay()); return iso(d);
}
export const monthStart = () => `${monthLocal()}-01`;
/** آخر يوم في الشهر yyyy-mm. */
export function monthEnd(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return iso(new Date(y, m, 0));
}
/** عدد الأيام الدراسية (الأحد–الخميس) بين تاريخين شاملًا. */
export function schoolDaysBetween(from: string, to: string): number {
  const [a, b] = [from, to].map(s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); });
  let n = 0;
  for (const d = a; d <= b; d.setDate(d.getDate() + 1)) if (d.getDay() <= 4) n++;
  return n;
}
export const formatDay = (s: string) => new Date(`${s}T12:00:00`).toLocaleDateString('ar-SA', {weekday: 'long', day: 'numeric', month: 'long'});

/** بداية اليوم المحلي (منتصف الليل بتوقيت الجهاز) كوقت UTC صريح، لمقارنة أعمدة timestamptz. */
export const dayStartIso = (day: string) => new Date(`${day}T00:00:00`).toISOString();
/** بداية اليوم التالي محليًا (حدّ أعلى غير شامل). */
export function nextDayStartIso(day: string): string {
  const d = new Date(`${day}T00:00:00`); d.setDate(d.getDate() + 1); return d.toISOString();
}
/** تاريخ yyyy-mm-dd لطابع زمني حسب توقيت الجهاز (لا UTC). */
export function localDay(ts: string): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
