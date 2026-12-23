// إنشاء جدول حصص المدرسة تلقائيًا.
//
// المدخلات: الإسنادات (معلم + فصل + مادة + عدد الحصص الأسبوعية)، وعدد الأيام والحصص.
// القيود الصارمة: لا يكون المعلم في فصلين في الوقت نفسه، ولا يكون للفصل حصتان في الوقت نفسه.
// القيود المرنة: لا تتكرر المادة في الفصل في اليوم نفسه إلا عند الحاجة، وتتوزع حصص المعلم على الأيام،
// وتُملأ الحصص الأولى قبل الأخيرة، وتقل الفراغات بين حصص المعلم.
// يجرّب ترتيبات كثيرة عشوائية ويحتفظ بأفضلها.

export type GenAssignment = {id: string; teacher_id: string; class_id: string; subject_id: string; weekly_periods: number};
export type Placement = {assignment_id: string; weekday: number; period: number}; // period يبدأ من 1
export type GenResult = {placements: Placement[]; unplaced: Record<string, number>; penalty: number};

type Lesson = {a: GenAssignment; t: number; c: number; key: number};

export function capacityProblems(assignments: GenAssignment[], days: number, periods: number) {
  const slots = days * periods;
  const byTeacher = new Map<string, number>();
  const byClass = new Map<string, number>();
  for (const a of assignments) {
    byTeacher.set(a.teacher_id, (byTeacher.get(a.teacher_id) ?? 0) + a.weekly_periods);
    byClass.set(a.class_id, (byClass.get(a.class_id) ?? 0) + a.weekly_periods);
  }
  return {
    slots,
    teachers: [...byTeacher].filter(([, n]) => n > slots).map(([id, n]) => ({id, n})),
    classes: [...byClass].filter(([, n]) => n > slots).map(([id, n]) => ({id, n})),
  };
}

/** blocked: خانات محجوزة للمعلم لا تُوضع فيها حصص، بصيغة `teacher_id|weekday|period` (period من 1). */
export function generateTimetable(assignments: GenAssignment[], days: number, periods: number, opts: {tries?: number; timeMs?: number; blocked?: Set<string>} = {}): GenResult {
  const tries = opts.tries ?? 300;
  const deadline = Date.now() + (opts.timeMs ?? 2500);
  const S = days * periods;
  const teacherIdx = new Map<string, number>();
  const classIdx = new Map<string, number>();
  const keyIdx = new Map<string, number>();
  const lessons: Lesson[] = [];
  for (const a of assignments) {
    if (!teacherIdx.has(a.teacher_id)) teacherIdx.set(a.teacher_id, teacherIdx.size);
    if (!classIdx.has(a.class_id)) classIdx.set(a.class_id, classIdx.size);
    const k = `${a.class_id}|${a.subject_id}`;
    if (!keyIdx.has(k)) keyIdx.set(k, keyIdx.size);
    for (let i = 0; i < Math.max(0, a.weekly_periods); i++)
      lessons.push({a, t: teacherIdx.get(a.teacher_id)!, c: classIdx.get(a.class_id)!, key: keyIdx.get(k)!});
  }
  const T = teacherIdx.size, C = classIdx.size, K = keyIdx.size;
  const tLoad = new Array(T).fill(0), cLoad = new Array(C).fill(0), kTotal = new Array(K).fill(0);
  for (const l of lessons) { tLoad[l.t]++; cLoad[l.c]++; kTotal[l.key]++; }
  const kPerDay = kTotal.map(n => Math.ceil(n / days)); // أقصى تكرار مقبول للمادة في اليوم

  let best: {at: Int32Array; unplaced: number; penalty: number} | null = null;

  for (let attempt = 0; attempt < tries; attempt++) {
    if (attempt > 0 && Date.now() > deadline) break;
    const tBusy = new Int32Array(T * S).fill(-1); // رقم الدرس في هذه الخانة، و-2 للمحجوز
    if (opts.blocked) for (const [tid, ti] of teacherIdx) for (let s = 0; s < S; s++)
      if (opts.blocked.has(`${tid}|${Math.floor(s / periods)}|${(s % periods) + 1}`)) tBusy[ti * S + s] = -2;
    const cBusy = new Int32Array(C * S).fill(-1);
    const kDay = new Int32Array(K * days);
    const tDay = new Int32Array(T * days);
    const at = new Int32Array(lessons.length).fill(-1);

    const put = (li: number, s: number) => {
      const l = lessons[li], d = Math.floor(s / periods);
      tBusy[l.t * S + s] = li; cBusy[l.c * S + s] = li; kDay[l.key * days + d]++; tDay[l.t * days + d]++; at[li] = s;
    };
    const take = (li: number) => {
      const l = lessons[li], s = at[li], d = Math.floor(s / periods);
      tBusy[l.t * S + s] = -1; cBusy[l.c * S + s] = -1; kDay[l.key * days + d]--; tDay[l.t * days + d]--; at[li] = -1;
    };
    const cost = (l: Lesson, s: number) => {
      const d = Math.floor(s / periods), p = s % periods;
      const same = kDay[l.key * days + d];
      let x = same >= kPerDay[l.key] ? 60 * (same - kPerDay[l.key] + 1) : same * 8;
      x += tDay[l.t * days + d] * 2;          // توزيع حصص المعلم على الأيام
      x += p * 0.6;                           // الحصص الأولى أولًا
      const prev = p > 0 && tBusy[l.t * S + s - 1] >= 0, next = p < periods - 1 && tBusy[l.t * S + s + 1] >= 0;
      if (prev || next) x -= 1.5;             // حصص المعلم متتالية بلا فراغ
      return x + Math.random() * 3;
    };

    // الأصعب أولًا: معلم أو فصل محمّل أكثر، مع شيء من العشوائية في كل محاولة
    const order = lessons.map((_, i) => i)
      .map(i => ({i, w: tLoad[lessons[i].t] + cLoad[lessons[i].c] + Math.random() * 6}))
      .sort((x, y) => y.w - x.w).map(x => x.i);

    let unplaced = 0;
    for (const li of order) {
      const l = lessons[li];
      let bestS = -1, bestCost = Infinity;
      for (let s = 0; s < S; s++) {
        if (tBusy[l.t * S + s] !== -1 || cBusy[l.c * S + s] >= 0) continue;
        const x = cost(l, s);
        if (x < bestCost) { bestCost = x; bestS = s; }
      }
      if (bestS >= 0) { put(li, bestS); continue; }

      // إصلاح: خانة الفصل فيها فارغة لكن المعلم مشغول بدرس آخر، فننقل ذلك الدرس إلى خانة أخرى.
      let fixed = false;
      for (let s = 0; s < S && !fixed; s++) {
        if (cBusy[l.c * S + s] >= 0) continue;
        const other = tBusy[l.t * S + s];
        if (other < 0) continue;
        const o = lessons[other];
        for (let s2 = 0; s2 < S; s2++) {
          if (s2 === s || tBusy[o.t * S + s2] !== -1 || cBusy[o.c * S + s2] >= 0) continue;
          take(other); put(other, s2); put(li, s); fixed = true; break;
        }
      }
      // إصلاح آخر: المعلم متفرغ لكن الفصل مشغول، فننقل درس الفصل.
      for (let s = 0; s < S && !fixed; s++) {
        if (tBusy[l.t * S + s] !== -1) continue;
        const other = cBusy[l.c * S + s];
        if (other < 0) continue;
        const o = lessons[other];
        for (let s2 = 0; s2 < S; s2++) {
          if (s2 === s || tBusy[o.t * S + s2] !== -1 || cBusy[o.c * S + s2] >= 0) continue;
          take(other); put(other, s2); put(li, s); fixed = true; break;
        }
      }
      if (!fixed) unplaced++;
    }

    let penalty = 0;
    for (let k = 0; k < K; k++) for (let d = 0; d < days; d++) penalty += Math.max(0, kDay[k * days + d] - kPerDay[k]) * 10;
    for (let t = 0; t < T; t++) for (let d = 0; d < days; d++) {
      let first = -1, last = -1, n = 0;
      for (let p = 0; p < periods; p++) if (tBusy[t * S + d * periods + p] >= 0) { if (first < 0) first = p; last = p; n++; }
      if (n) penalty += last - first + 1 - n; // فراغات المعلم
    }

    if (!best || unplaced < best.unplaced || (unplaced === best.unplaced && penalty < best.penalty)) {
      best = {at: at.slice(), unplaced, penalty};
      if (unplaced === 0 && penalty === 0) break;
    }
  }

  const placements: Placement[] = [];
  const unplacedBy: Record<string, number> = {};
  lessons.forEach((l, i) => {
    const s = best ? best.at[i] : -1;
    if (s < 0) unplacedBy[l.a.id] = (unplacedBy[l.a.id] ?? 0) + 1;
    else placements.push({assignment_id: l.a.id, weekday: Math.floor(s / periods), period: (s % periods) + 1});
  });
  return {placements, unplaced: unplacedBy, penalty: best?.penalty ?? 0};
}

type SwapAssignment = {id: string; teacher_id: string; class_id: string};
export type SwapSlot = {d: number; p: number};
export type SwapPlan = {grid: Record<string, string>; classes: string[]} | {blockedTeacher: string; at: SwapSlot};

// تبديل خانتين في فصل. إن كان المعلم مشغولًا في فصل آخر في الوقت الجديد، تُبدَّل الخانتان نفسهما
// في ذلك الفصل أيضًا، وهكذا حتى لا يبقى تعارض. لا يمنع التبديل إلا وقت محجوز لمعلم.
export function planSwap(grid: Record<string, string>, byId: Map<string, SwapAssignment>, classId: string, from: SwapSlot, to: SwapSlot, blocked: Set<string>): SwapPlan {
  const key = (c: string, s: SwapSlot) => `${c}|${s.d}|${s.p}`;
  const teacherIn = (c: string, s: SwapSlot) => byId.get(grid[key(c, s)])?.teacher_id;
  const classIds = [...new Set(Object.keys(grid).map(k => k.split('|')[0]))];
  const classes = [classId];
  for (let i = 0; i < classes.length; i++) {
    for (const [a, b] of [[from, to], [to, from]]) {
      const teacher = teacherIn(classes[i], a);
      if (!teacher) continue;
      if (blocked.has(`${teacher}|${b.d}|${b.p}`)) return {blockedTeacher: teacher, at: b};
      for (const c of classIds) if (!classes.includes(c) && teacherIn(c, b) === teacher) classes.push(c);
    }
  }
  const next = {...grid};
  for (const c of classes) {
    const x = grid[key(c, from)], y = grid[key(c, to)];
    if (y) next[key(c, from)] = y; else delete next[key(c, from)];
    if (x) next[key(c, to)] = x; else delete next[key(c, to)];
  }
  return {grid: next, classes};
}
