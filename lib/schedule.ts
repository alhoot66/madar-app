import {DEFAULT_BELL, stagePeriods, toMin, type Period} from './bell';

// أوقات الحصص الافتراضية. أوقات كل مدرسة ومرحلة تُضبط من «الجرس المدرسي» (useBell في lib/bell.ts).
export const PERIODS: Period[] = stagePeriods(DEFAULT_BELL.winter[0]);

export const WEEKDAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];

/** رقم الحصة الجارية، أو null خارج وقت الحصص. */
export function currentPeriod(now: Date, periods: Period[] = PERIODS): number | null {
  const t = now.getHours() * 60 + now.getMinutes();
  return periods.find(p => t >= toMin(p.start) && t < toMin(p.end))?.n ?? null;
}

/** 0 = الأحد ... 4 = الخميس، وغير ذلك (الجمعة والسبت) null. */
export function schoolWeekday(now: Date): number | null {
  const d = now.getDay();
  return d <= 4 ? d : null;
}
