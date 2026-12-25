const ZONE = 'Asia/Riyadh';

export type RiyadhClock = {day: string; weekday: number | null; minutes: number; label: string};

/** الوقت الآن بتوقيت الرياض، لا بتوقيت جهاز المستخدم. weekday: 0 أحد … 4 خميس، والجمعة والسبت null. */
export function riyadhClock(now = new Date()): RiyadhClock {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONE, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  const weekdayName = get('weekday');
  const map: Record<string, number | null> = {Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: null, Sat: null};
  const hour = Number(get('hour'));
  const minute = Number(get('minute'));
  return {
    day: `${get('year')}-${get('month')}-${get('day')}`,
    weekday: weekdayName in map ? map[weekdayName] : null,
    minutes: hour * 60 + minute,
    label: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}
