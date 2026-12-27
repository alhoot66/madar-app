import type {SupabaseClient} from '@supabase/supabase-js';
import {fetchAll} from './fetch-all';
import {isOffline} from './offline';

// بيانات «الإدارة الصفية» لفصل واحد: الطلاب، والغائبون اليوم، ونقاط المشاركة، والملاحظات، ومخطط الجلوس.
// كل كتابة تدخل طابورًا على الجهاز ثم تُرفع، فلا يضيع شيء إذا انقطعت الشبكة وسط الحصة.

export type Student = {id: string; full_name: string};
export type Point = {id: string; student_id: string; subject_id: string | null; day: string};
export type Note = {id: string; student_id: string; note: string; day: string; created_at: string};
export type Seats = {cols: number; seats: (string | null)[]};
export type Room = {
  day: string;
  students: Student[];
  absent: string[];
  /** مجموع النقاط قبل اليوم: مفتاحه «الطالب|المادة». */
  before: Record<string, number>;
  points: Point[]; // نقاط اليوم
  notes: Note[];
  seats: Seats | null;
};

const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) || 'null') as T | null; } catch { return null; } };
const write = (k: string, v: unknown): boolean => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

// ---------- الطابور ----------
type Op = {
  key: string; // العملية الأحدث تحل محل الأقدم على الشيء نفسه
  stamp: string;
  userId: string;
  table: 'participation_points' | 'classroom_notes' | 'classroom_seats';
  row?: Record<string, unknown>; // إضافة أو تعديل
  remove?: string; // حذف بالرقم
};
const Q = 'madar_room_queue';
const queue = () => read<Op[]>(Q) ?? [];

export const newId = (): string => crypto.randomUUID();
export const pendingRoom = (userId: string) => queue().filter(o => o.userId === userId).length;

/** يعيد false إذا امتلأت ذاكرة الجهاز ولم تُحفظ العملية. */
export function push(op: Omit<Op, 'stamp'>): boolean {
  return write(Q, [...queue().filter(o => o.key !== op.key), {...op, stamp: newId()}]);
}

export const isMissingTable = (e: {code?: string; message?: string} | null) =>
  !!e && (/^(PGRST205|42P01)$/.test(e.code ?? '') || /schema cache|does not exist/i.test(e.message ?? ''));
// رفض نهائي من قاعدة البيانات (الطالب نُقل أو حُذف، أو الفصل لم يعد للمعلم): إعادة المحاولة لا تفيد.
const isRejected = (code?: string) => /^(23\d{3}|22\w{3}|42501)$/.test(code ?? '');

export type FlushResult = {left: number; rejected: number; missing: boolean};
let running: Promise<FlushResult> | null = null;

/** يرفع ما في الطابور لهذا المستخدم بالترتيب. ما تعذر رفعه لضعف الشبكة يبقى للمحاولة التالية. */
export function flushRoom(db: SupabaseClient, userId: string): Promise<FlushResult> {
  // رفع واحد في كل وقت؛ ومن طلب أثناءه يُرفع ما أضافه بعده.
  const prev = running;
  const next = (async () => { if (prev) await prev.catch(() => {}); return drain(db, userId); })();
  running = next;
  next.finally(() => { if (running === next) running = null; }).catch(() => {});
  return next;
}

async function drain(db: SupabaseClient, userId: string): Promise<FlushResult> {
  let rejected = 0, missing = false;
  // بلا جلسة صالحة يرفض الخادم كل شيء: ننتظر الدخول ولا نعدّه رفضًا نهائيًا.
  const {data: {session}} = await db.auth.getSession();
  if (session?.user.id !== userId) return {left: pendingRoom(userId), rejected, missing};
  while (!isOffline()) {
    const op = queue().find(o => o.userId === userId);
    if (!op) break;
    const t = db.from(op.table);
    const {error} = op.remove ? await t.delete().eq('id', op.remove)
      : op.table === 'classroom_seats' ? await t.upsert(op.row!, {onConflict: 'teacher_id,class_id'})
      : await t.upsert(op.row!, {onConflict: 'id', ignoreDuplicates: true});
    if (error) {
      if (isMissingTable(error)) { missing = true; break; }
      if (!isRejected(error.code)) break;
      rejected++;
    }
    // نحذف العملية نفسها فقط: ربما حلّت محلها عملية أحدث أثناء الرفع.
    write(Q, queue().filter(o => o.stamp !== op.stamp));
  }
  return {left: pendingRoom(userId), rejected, missing};
}

// ---------- القراءة ----------
const cacheKey = (userId: string, classId: string) => `madar_room_${userId}_${classId}`;
export const cacheRoom = (userId: string, classId: string, room: Room) => write(cacheKey(userId, classId), room);

export const pointKey = (studentId: string, subjectId: string | null) => `${studentId}|${subjectId ?? ''}`;

/** آخر نسخة محفوظة. إن كانت من يوم سابق تُضاف نقاطها إلى المجموع، ويبدأ اليوم من الصفر. */
export function readRoom(userId: string, classId: string, today: string): Room | null {
  const r = read<Room>(cacheKey(userId, classId));
  return r && rollDay(r, today);
}

export function rollDay(r: Room, today: string): Room {
  if (r.day === today) return r;
  const before = {...r.before};
  for (const p of r.points) before[pointKey(p.student_id, p.subject_id)] = (before[pointKey(p.student_id, p.subject_id)] ?? 0) + 1;
  return {...r, day: today, before, points: [], absent: []};
}

/** يحمّل الفصل من الخادم، ثم يضيف فوقه ما لم يُرفع بعد من هذا الجهاز. */
export async function loadRoom(db: SupabaseClient, userId: string, classId: string, today: string): Promise<{room: Room; missing: boolean}> {
  const students = await fetchAll<Student>((from, to) =>
    db.from('students').select('id,full_name').eq('class_id', classId).order('full_name').order('id').range(from, to));
  const ids = students.map(s => s.id);
  const room: Room = {day: today, students, absent: [], before: {}, points: [], notes: [], seats: null};
  if (!ids.length) return {room, missing: false};

  // لا نفترض أن النتيجة صفر إذا فشلت القراءة: نرمي الخطأ لتبقى النسخة المحفوظة.
  let missing = false;
  const optional = async <T,>(p: Promise<T[]>): Promise<T[]> => {
    try { return await p; } catch (e) {
      if (isMissingTable(e as {message?: string})) { missing = true; return []; }
      throw e;
    }
  };
  const [points, notes, seats, periods, daily] = await Promise.all([
    optional(fetchAll<Point & {points: number}>((from, to) =>
      db.from('participation_points').select('id,student_id,subject_id,day,points').eq('teacher_id', userId).in('student_id', ids).order('created_at').order('id').range(from, to))),
    optional(fetchAll<Note>((from, to) =>
      db.from('classroom_notes').select('id,student_id,note,day,created_at').eq('teacher_id', userId).in('student_id', ids).order('created_at', {ascending: false}).order('id').range(from, to))),
    optional(fetchAll<Seats>((from, to) =>
      db.from('classroom_seats').select('cols,seats').eq('teacher_id', userId).eq('class_id', classId).range(from, to))),
    db.from('period_attendance').select('student_id,period,status').eq('day', today).in('student_id', ids),
    db.from('attendance').select('student_id,status,reason').eq('day', today).in('student_id', ids),
  ]);

  for (const p of points) {
    if (p.day === today) room.points.push({id: p.id, student_id: p.student_id, subject_id: p.subject_id, day: p.day});
    else { const k = pointKey(p.student_id, p.subject_id); room.before[k] = (room.before[k] ?? 0) + p.points; }
  }
  room.notes = notes;
  room.seats = seats[0] ?? null;
  room.absent = absentNow(ids, periods.data ?? [], daily.data ?? []);
  return {room: overlay(room, userId, classId), missing};
}

/** الغائب الآن: حسب آخر حصة مرصودة اليوم، أو ما سجّلته الإدارة (غياب، انصراف مبكر...). */
export function absentNow(
  ids: string[],
  periods: {student_id: string; period: number; status: string}[],
  daily: {student_id: string; status: string; reason: string | null}[],
): string[] {
  const out = (s?: string) => s === 'absent' || s === 'excused';
  const last = new Map<string, {period: number; status: string}>();
  for (const r of periods) if (r.period > (last.get(r.student_id)?.period ?? 0)) last.set(r.student_id, r);
  const day = new Map(daily.map(r => [r.student_id, r]));
  return ids.filter(id => {
    const p = last.get(id), d = day.get(id);
    return p ? out(p.status) || (!!d?.reason && out(d.status)) : out(d?.status);
  });
}

function overlay(room: Room, userId: string, classId: string): Room {
  const r = {...room, before: {...room.before}, points: [...room.points], notes: [...room.notes]};
  const has = new Set(r.students.map(s => s.id));
  for (const op of queue()) {
    if (op.userId !== userId) continue;
    if (op.table === 'classroom_seats') {
      if (op.row?.class_id === classId) r.seats = {cols: op.row.cols as number, seats: op.row.seats as (string | null)[]};
    } else if (op.remove) {
      r.points = r.points.filter(p => p.id !== op.remove);
      r.notes = r.notes.filter(n => n.id !== op.remove);
    } else if (op.row && has.has(op.row.student_id as string)) {
      if (op.table === 'classroom_notes') {
        const n = op.row as unknown as Note;
        if (!r.notes.some(x => x.id === n.id)) r.notes.unshift(n);
      } else {
        const p = op.row as unknown as Point;
        if (p.day !== r.day) { const k = pointKey(p.student_id, p.subject_id); r.before[k] = (r.before[k] ?? 0) + 1; }
        else if (!r.points.some(x => x.id === p.id)) r.points.push(p);
      }
    }
  }
  return r;
}

// ---------- حسابات بلا شبكة ----------
/** الاسم الأول والأخير، ويبقى الاسم كاملًا إذا تشابه اسمان. */
export function shortNames(students: Student[]): Map<string, string> {
  const joined = /^(آل|ال|بن|أبو|ابو|عبد)$/; // «آل فلان» اسم واحد
  const short = (n: string) => {
    const w = n.trim().split(/\s+/);
    if (w.length < 3) return n.trim();
    return [w[0], ...w.slice(joined.test(w[w.length - 2]) && w.length > 3 ? -2 : -1)].join(' ');
  };
  const count = new Map<string, number>();
  for (const s of students) count.set(short(s.full_name), (count.get(short(s.full_name)) ?? 0) + 1);
  return new Map(students.map(s => [s.id, count.get(short(s.full_name))! > 1 ? s.full_name : short(s.full_name)]));
}

/** يطابق المخطط المحفوظ مع قائمة الفصل الحالية: من خرج يُفرَّغ مقعده، والجديد يأخذ أول مقعد فارغ. */
export function fitSeats(saved: Seats | null, students: Student[]): Seats {
  const cols = saved?.cols ?? 4;
  const left = new Set(students.map(s => s.id));
  const seats: (string | null)[] = (saved?.seats ?? []).map(id => (id && left.delete(id) ? id : null));
  for (const s of students) {
    if (!left.has(s.id)) continue;
    const free = seats.indexOf(null);
    if (free >= 0) seats[free] = s.id; else seats.push(s.id);
  }
  while (seats.length % cols || !seats.length) seats.push(null);
  return {cols, seats};
}

/** يغيّر عدد الأعمدة مع بقاء ترتيب الطلاب، ويحذف الصفوف الفارغة في الآخر. */
export function setCols(s: Seats, cols: number): Seats {
  const seats = [...s.seats];
  while (seats.length && seats[seats.length - 1] === null) seats.pop();
  while (seats.length % cols || !seats.length) seats.push(null);
  return {cols, seats};
}

export function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** يقسم القائمة عشوائيًا إلى مجموعات لا يزيد الفرق بينها على طالب واحد. */
export function makeGroups(ids: string[], count: number): string[][] {
  const n = Math.max(1, Math.min(count, ids.length));
  const groups: string[][] = Array.from({length: n}, () => []);
  shuffle(ids).forEach((id, i) => groups[i % n].push(id));
  return groups;
}

export const localRead = read;
export const localWrite = write;
