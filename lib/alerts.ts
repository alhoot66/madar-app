// تنبيه الغياب المتكرر: من غاب ٣ أيام دراسية متتالية، أو ٥ أيام أو أكثر في الشهر.
// الأيام الدراسية الأحد إلى الخميس. الإجازات تقطع التتابع (لا نعرفها).

export type AbsentRow = {student_id: string; day: string};
export type Flag = {studentId: string; streak: number; month: number};

export const STREAK_LIMIT = 3;
export const MONTH_LIMIT = 5;

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const isSchoolDay = (d: Date) => d.getDay() <= 4; // 0 = الأحد ... 4 = الخميس

/** يرجع إلى اليوم الدراسي السابق (يتخطى الجمعة والسبت). */
function prevSchoolDay(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  while (!isSchoolDay(x)) x.setDate(x.getDate() - 1);
  return x;
}

/**
 * absent: صفوف الغياب (status = absent) لآخر ٣٥ يومًا فقط.
 * recordedToday: الطلاب الذين سُجّلت لهم أي حالة اليوم (حتى لا يقطع «لم يُسجَّل بعد» التتابع).
 */
export function repeatedAbsence(absent: AbsentRow[], recordedToday: Set<string>, today: string): Flag[] {
  const [y, m, d] = today.split('-').map(Number);
  const start = new Date(y, m - 1, d);
  const month = today.slice(0, 7);
  const days = new Map<string, Set<string>>();
  for (const r of absent) {
    if (!days.has(r.student_id)) days.set(r.student_id, new Set());
    days.get(r.student_id)!.add(r.day);
  }
  const out: Flag[] = [];
  for (const [id, set] of days) {
    let streak = 0;
    let cur = isSchoolDay(start) ? start : prevSchoolDay(start);
    for (let i = 0; i < 40; i++) {
      const key = iso(cur);
      if (set.has(key)) streak++;
      else if (key === today && !recordedToday.has(id)) { /* اليوم لم يُسجَّل بعد: نتجاوزه */ }
      else break;
      cur = prevSchoolDay(cur);
    }
    const inMonth = [...set].filter(k => k.startsWith(month)).length;
    if (streak >= STREAK_LIMIT || inMonth >= MONTH_LIMIT) out.push({studentId: id, streak, month: inMonth});
  }
  return out.sort((a, b) => b.streak - a.streak || b.month - a.month);
}
