// أوقات الحصص الافتراضية (بداية كل حصة). عدّلها هنا لتناسب مدرستك.
export const PERIODS: {n: number; start: string; end: string}[] = [
  {n: 1, start: '07:00', end: '07:45'},
  {n: 2, start: '07:45', end: '08:30'},
  {n: 3, start: '08:30', end: '09:15'},
  {n: 4, start: '09:40', end: '10:25'},
  {n: 5, start: '10:25', end: '11:10'},
  {n: 6, start: '11:10', end: '11:55'},
  {n: 7, start: '11:55', end: '12:40'},
];

export const WEEKDAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];

const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

/** رقم الحصة الجارية، أو null خارج وقت الحصص. */
export function currentPeriod(now: Date): number | null {
  const t = now.getHours() * 60 + now.getMinutes();
  return PERIODS.find(p => t >= mins(p.start) && t < mins(p.end))?.n ?? null;
}

/** 0 = الأحد ... 4 = الخميس، وغير ذلك (الجمعة والسبت) null. */
export function schoolWeekday(now: Date): number | null {
  const d = now.getDay();
  return d <= 4 ? d : null;
}
