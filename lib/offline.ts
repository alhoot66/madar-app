// العمل دون اتصال: طابور حفظ الغياب، وذاكرة محلية للفصول وملف المستخدم.
// كله في localStorage على جهاز المعلم نفسه، ولا يحتوي كلمات مرور.
export type AttRow = {school_id: string; student_id: string; day: string; status: string; recorded_by: string; reason: string | null};
export type CachedClass = {name: string; students: {id: string; full_name: string; guardian_phone: string | null}[]};

const Q = 'madar_att_queue';
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* الذاكرة ممتلئة */ } };

export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

export const queued = (): AttRow[] => read<AttRow[]>(Q, []);
export const pendingCount = () => queued().length;

/** يضيف الصفوف للطابور؛ الأحدث يحل محل الأقدم لنفس الطالب واليوم. */
export function enqueue(rows: AttRow[]) {
  const map = new Map(queued().map(r => [`${r.student_id}|${r.day}`, r]));
  for (const r of rows) map.set(`${r.student_id}|${r.day}`, r);
  write(Q, [...map.values()]);
}

type Upserter = (rows: AttRow[]) => PromiseLike<{error: unknown}>;

/** يرفع ما في الطابور لهذا المستخدم فقط. ما فشل يبقى للمحاولة التالية. */
export async function flush(userId: string, upsert: Upserter): Promise<{sent: number; left: number}> {
  const all = queued();
  const mine = all.filter(r => r.recorded_by === userId);
  const others = all.filter(r => r.recorded_by !== userId);
  let sent = 0;
  const failed: AttRow[] = [];
  for (let i = 0; i < mine.length; i += 200) {
    const chunk = mine.slice(i, i + 200);
    const {error} = await upsert(chunk);
    if (error) failed.push(...chunk); else sent += chunk.length;
  }
  write(Q, [...others, ...failed]);
  return {sent, left: others.length + failed.length};
}

export const cacheClass = (id: string, c: CachedClass) => write(`madar_cls_${id}`, c);
export const readClass = (id: string): CachedClass | null => read<CachedClass | null>(`madar_cls_${id}`, null);

export type CachedProfile = {role: string; school_id: string; schools: {name: string; school_type: string | null; solo?: boolean} | null};
export const cacheProfile = (userId: string, p: CachedProfile) => write('madar_profile', {userId, p});
export const readProfile = (): {userId: string; p: CachedProfile} | null => read('madar_profile', null);

// طابور غياب الحصص (الحصة الأولى، الثانية...) بنفس فكرة طابور اليوم.
export type PeriodRow = {school_id: string; student_id: string; day: string; period: number; status: string; recorded_by: string};
const PQ = 'madar_patt_queue';
export const queuedPeriods = (): PeriodRow[] => read<PeriodRow[]>(PQ, []);
export function enqueuePeriods(rows: PeriodRow[]) {
  const map = new Map(queuedPeriods().map(r => [`${r.student_id}|${r.day}|${r.period}`, r]));
  for (const r of rows) map.set(`${r.student_id}|${r.day}|${r.period}`, r);
  write(PQ, [...map.values()]);
}
export async function flushPeriods(userId: string, upsert: (rows: PeriodRow[]) => PromiseLike<{error: unknown}>): Promise<{sent: number; left: number}> {
  const all = queuedPeriods();
  const mine = all.filter(r => r.recorded_by === userId), others = all.filter(r => r.recorded_by !== userId);
  let sent = 0; const failed: PeriodRow[] = [];
  for (let i = 0; i < mine.length; i += 200) {
    const chunk = mine.slice(i, i + 200);
    const {error} = await upsert(chunk);
    if (error) failed.push(...chunk); else sent += chunk.length;
  }
  write(PQ, [...others, ...failed]);
  return {sent, left: others.length + failed.length};
}
