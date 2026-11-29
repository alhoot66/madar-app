// تاريخ اليوم بصيغة yyyy-mm-dd حسب توقيت جهاز المستخدم (وليس UTC)، حتى لا ينزاح اليوم قبل الفجر.
export function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const monthLocal = () => todayLocal().slice(0, 7);

export const STATUS_LABEL: Record<string, string> = {present: 'حاضر', absent: 'غائب', late: 'متأخر', excused: 'بعذر'};
