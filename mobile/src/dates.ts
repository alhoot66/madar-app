export function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const monthLocal = () => todayLocal().slice(0, 7);

export const STATUS_LABEL: Record<string, string> = {present: 'حاضر', absent: 'غائب', late: 'متأخر', excused: 'بعذر'};

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const next = new Date(y, m - 1, d + delta);
  return iso(next);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const next = new Date(y, m - 1 + delta, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
}

export function monthEnd(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return iso(new Date(y, m, 0));
}

export function formatDay(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString('ar-SA', {weekday: 'long', day: 'numeric', month: 'long'});
}

export function formatMonth(month: string): string {
  return new Date(`${month}-01T12:00:00`).toLocaleDateString('ar-SA', {month: 'long', year: 'numeric'});
}
