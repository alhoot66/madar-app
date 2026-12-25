import type {SupabaseClient} from '@supabase/supabase-js';

/** حصة معتمدة في جدول المعلم. المسودة تبقى في شاشة الإدارة حتى «اعتماد الجدول». */
export type TeacherSlot = {
  weekday: number;
  period: number;
  class_id: string;
  subject_id: string | null;
};

export type TeacherTimetable = {
  slots: TeacherSlot[];
  classes: Map<string, {id: string; name: string; stage?: string | null}>;
  subjects: Map<string, string>;
  blocked: Set<string>;
};

const slotKey = (weekday: number, period: number) => `${weekday}-${period}`;

/**
 * جدول المعلم المعتمد فقط: صفوف `timetable` التي كتبتها الإدارة عند الاعتماد.
 * RLS يسمح للمعلم بقراءة صفوفه هو، وللإدارة بقراءة جداول المدرسة.
 */
export async function loadTeacherTimetable(db: SupabaseClient, teacherId: string): Promise<TeacherTimetable> {
  const [timed, classes, subjects, blocked, assignments] = await Promise.all([
    db.from('timetable').select('weekday,period,class_id,subject_id').eq('teacher_id', teacherId),
    db.from('classes').select('id,name,stage'),
    db.from('subjects').select('id,name'),
    db.from('teacher_blocked_periods').select('weekday,period').eq('teacher_id', teacherId),
    db.from('teacher_assignments').select('class_id,subject_id').eq('teacher_id', teacherId),
  ]);

  let rows = timed.data as TeacherSlot[] | null;
  if (timed.error) {
    // قبل migration 024 لا يوجد subject_id. الجدول نفسه هو المعتمد بعد ضغط الإدارة «اعتماد الجدول».
    const old = await db.from('timetable').select('weekday,period,class_id').eq('teacher_id', teacherId);
    if (old.error) throw new Error(old.error.message);
    rows = (old.data ?? []).map(r => ({...r, subject_id: null}));
  }
  if (classes.error) throw new Error(classes.error.message);

  const byClass = new Map<string, string>();
  if (!assignments.error) {
    for (const a of assignments.data ?? []) {
      if (a.class_id && a.subject_id && !byClass.has(a.class_id)) byClass.set(a.class_id, a.subject_id);
    }
  }

  const slots = (rows ?? []).map(r => ({
    weekday: r.weekday,
    period: r.period,
    class_id: r.class_id,
    subject_id: r.subject_id ?? byClass.get(r.class_id) ?? null,
  }));

  return {
    slots,
    classes: new Map((classes.data ?? []).map(c => [c.id, c])),
    subjects: new Map((subjects.error ? [] : subjects.data ?? []).map(s => [s.id, s.name])),
    blocked: new Set(blocked.error ? [] : (blocked.data ?? []).map(r => slotKey(r.weekday, r.period))),
  };
}

export function timetableSlotKey(weekday: number, period: number) {
  return slotKey(weekday, period);
}
