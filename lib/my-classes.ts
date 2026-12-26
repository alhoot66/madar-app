import type {SupabaseClient} from '@supabase/supabase-js';
import {fetchAll} from './fetch-all';
import {riyadhClock} from './riyadh';

export type VisibleClass = {id: string; name: string; stage: string | null};

/**
 * فصول الحساب الحالي.
 * الإدارة ترى كل فصول المدرسة. المعلم يرى فقط ما أُسند إليه أو ما له فيه حصة في الجدول المعتمد.
 */
export async function loadVisibleClasses(
  db: SupabaseClient,
  opts: {schoolId: string; manager: boolean; teacherId?: string},
): Promise<VisibleClass[]> {
  if (opts.manager) {
    return fetchAll<VisibleClass>((from, to) =>
      db.from('classes').select('id,name,stage').eq('school_id', opts.schoolId).order('stage').order('name').range(from, to));
  }
  const teacherId = opts.teacherId ?? '';
  const [assigned, scheduled] = await Promise.all([
    db.from('teacher_assignments').select('class_id').eq('teacher_id', teacherId),
    db.from('timetable').select('class_id').eq('teacher_id', teacherId),
  ]);
  if (assigned.error && scheduled.error) throw new Error(assigned.error.message);
  const ids = [...new Set([...(assigned.data ?? []), ...(scheduled.data ?? [])].map(r => r.class_id).filter(Boolean))];
  if (!ids.length) return [];
  const {data, error} = await db.from('classes').select('id,name,stage').in('id', ids).order('stage').order('name');
  if (error) throw new Error(error.message);
  return (data ?? []) as VisibleClass[];
}

/** يمنع المعلم من فتح فصل ليس من فصوله، حتى لو كتب رقم الفصل في الرابط. */
export async function teacherCanOpenClass(
  db: SupabaseClient,
  opts: {schoolId: string; manager: boolean; teacherId?: string; classId: string},
): Promise<boolean> {
  if (opts.manager) return true;
  const classes = await loadVisibleClasses(db, opts);
  return classes.some(c => c.id === opts.classId);
}

/** حصص الانتظار المكلَّف بها المعلم اليوم (بتوقيت الرياض، كما في قاعدة البيانات). */
export async function loadMyCovers(db: SupabaseClient, teacherId: string): Promise<{class_id: string; period: number}[]> {
  const {data, error} = await db.from('cover_lessons').select('class_id,period').eq('cover_teacher_id', teacherId).eq('day', riyadhClock().day);
  return error ? [] : (data ?? []);
}
