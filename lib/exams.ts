// قسم الاختبارات: دوال بحتة لتوزيع الطلاب على اللجان وتوزيع الملاحظين بعدالة.

/** الصف من اسم الفصل: «الأول المتوسط / أ» ← «الأول المتوسط». */
export function gradeOf(className: string): string {
  const s = className.trim();
  const cut = s.split(/\s*[\/\-–|]\s*/)[0].trim();
  if (cut && cut !== s) return cut;
  // «الرابع أ» أو «الرابع 1»: نحذف الشعبة إن كانت حرفًا أو رقمًا قصيرًا.
  const parts = s.split(/\s+/);
  if (parts.length > 1 && parts[parts.length - 1].length <= 2) return parts.slice(0, -1).join(' ');
  return s;
}

/** ترتيب الصفوف: الابتدائي ثم المتوسط، ثم حسب رقم الصف. */
const ORDER = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس'];
export function gradeRank(grade: string): number {
  const mid = /متوسط/.test(grade) ? 10 : /ثانوي/.test(grade) ? 20 : 0;
  const i = ORDER.findIndex(o => grade.includes(o));
  return mid + (i < 0 ? 9 : i);
}
export const sortGrades = (gs: string[]) => [...new Set(gs)].sort((a, b) => gradeRank(a) - gradeRank(b) || a.localeCompare(b, 'ar'));

export type SeatStudent = {id: string; full_name: string; grade: string; class_name: string};
export type SeatRoom = {id: string; number: number; capacity: number};
export type Seat = {student_id: string; room_id: string; seat_no: number};

/**
 * توزيع الطلاب على اللجان.
 *  - separate: كل صف متتابع (لجنة لصف واحد قدر الإمكان).
 *  - mixed: يتناوب صفّان في اللجنة الواحدة (طالب من صف ثم طالب من صف آخر) للحد من الغش.
 * أرقام الجلوس متسلسلة من startSeat حسب ترتيب اللجان.
 */
export function distributeSeats(students: SeatStudent[], rooms: SeatRoom[], mode: 'separate' | 'mixed', startSeat: number): {seats: Seat[]; leftover: number} {
  const grades = sortGrades(students.map(s => s.grade));
  const byGrade = grades.map(g => students.filter(s => s.grade === g).sort((a, b) => a.class_name.localeCompare(b.class_name, 'ar') || a.full_name.localeCompare(b.full_name, 'ar')));
  let order: SeatStudent[] = [];
  if (mode === 'separate') order = byGrade.flat();
  else {
    // نزاوج الصف الأصغر مع الأكبر بعده بنصف القائمة (مثل الرابع مع الأول المتوسط)، ثم نتناوب.
    const half = Math.ceil(byGrade.length / 2);
    for (let i = 0; i < half; i++) {
      const a = byGrade[i], b = byGrade[i + half] ?? [];
      for (let k = 0; k < Math.max(a.length, b.length); k++) {
        if (a[k]) order.push(a[k]);
        if (b[k]) order.push(b[k]);
      }
    }
  }
  const sorted = [...rooms].sort((a, b) => a.number - b.number);
  const seats: Seat[] = [];
  let i = 0, no = startSeat;
  for (const r of sorted) {
    for (let c = 0; c < r.capacity && i < order.length; c++, i++) seats.push({student_id: order[i].id, room_id: r.id, seat_no: no++});
  }
  return {seats, leftover: order.length - i};
}

export type Teacher = {user_id: string; full_name: string};
export type Need = {day: string; slot: number; room_id: string; busy: Set<string>};
export type Assign = {day: string; slot: number; room_id: string; teacher_id: string};

/**
 * توزيع الملاحظين بعدالة: لكل لجنة في كل فترة، الأقل ملاحظة حتى الآن،
 * مع استبعاد معلم المادة (busy) ومن كُلّف في الفترة نفسها.
 */
export function assignInvigilators(needs: Need[], perRoom: number, teachers: Teacher[], existing: Assign[]): {rows: Assign[]; missing: number} {
  const count = new Map<string, number>();
  for (const e of existing) count.set(e.teacher_id, (count.get(e.teacher_id) ?? 0) + 1);
  const taken = new Map<string, Set<string>>();
  const key = (d: string, s: number) => `${d}|${s}`;
  for (const e of existing) { const k = key(e.day, e.slot); taken.set(k, (taken.get(k) ?? new Set()).add(e.teacher_id)); }
  const rows: Assign[] = [];
  let missing = 0;
  for (const n of needs) {
    const k = key(n.day, n.slot);
    const t = taken.get(k) ?? new Set<string>();
    const have = existing.filter(e => e.day === n.day && e.slot === n.slot && e.room_id === n.room_id).length;
    for (let j = have; j < perRoom; j++) {
      const free = teachers.filter(x => !t.has(x.user_id) && !n.busy.has(x.user_id))
        .sort((a, b) => (count.get(a.user_id) ?? 0) - (count.get(b.user_id) ?? 0) || a.full_name.localeCompare(b.full_name, 'ar'));
      const who = free[0];
      if (!who) { missing++; continue; }
      t.add(who.user_id);
      count.set(who.user_id, (count.get(who.user_id) ?? 0) + 1);
      rows.push({day: n.day, slot: n.slot, room_id: n.room_id, teacher_id: who.user_id});
    }
    taken.set(k, t);
  }
  return {rows, missing};
}

export const SLOT_NAMES = ['الفترة الأولى', 'الفترة الثانية', 'الفترة الثالثة'];
