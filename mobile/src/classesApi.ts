import {supabase} from './supabase';
import type {ClassRow, Student} from './types';

const PAGE = 1000;

async function fetchPages<T>(build: (from: number, to: number) => PromiseLike<{data: T[] | null; error: {message: string} | null}>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const {data, error} = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

/** الإدارة ترى كل فصول المدرسة. المعلم يرى فصوله المسندة أو الموجودة في جدوله المعتمد فقط. */
export async function loadClasses(schoolId: string, opts?: {manager?: boolean; teacherId?: string}): Promise<ClassRow[]> {
  if (opts?.manager !== false) {
    return fetchPages<ClassRow>((from, to) =>
      supabase.from('classes').select('id,name,stage').eq('school_id', schoolId).order('stage').order('name').range(from, to),
    );
  }
  const teacherId = opts.teacherId ?? '';
  const [assigned, scheduled] = await Promise.all([
    supabase.from('teacher_assignments').select('class_id').eq('teacher_id', teacherId),
    supabase.from('timetable').select('class_id').eq('teacher_id', teacherId),
  ]);
  const ids = [...new Set([...(assigned.data ?? []), ...(scheduled.data ?? [])].map(r => r.class_id).filter(Boolean))];
  if (!ids.length) return [];
  const {data, error} = await supabase.from('classes').select('id,name,stage').in('id', ids).order('stage').order('name');
  if (error) throw new Error(error.message);
  return (data ?? []) as ClassRow[];
}

/** طلاب فصل واحد. إن تعذر عمود جوال ولي الأمر نعيد المحاولة بدونه حتى لا تختفي القائمة. */
export async function loadClassStudents(classId: string): Promise<Student[]> {
  try {
    return await fetchPages<Student>((from, to) =>
      supabase.from('students').select('id,full_name,guardian_phone').eq('class_id', classId).order('full_name').range(from, to),
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : '';
    if (!/guardian_phone/i.test(message)) throw e;
    return fetchPages<Student>((from, to) =>
      supabase.from('students').select('id,full_name').eq('class_id', classId).order('full_name').range(from, to),
    );
  }
}

/** المعلم يفتح فقط فصلًا مسندًا إليه أو موجودًا في جدوله المعتمد. */
export async function teacherOwnsClass(profile: {role: string; school_id: string}, classId: string): Promise<boolean> {
  if (profile.role === 'admin' || profile.role === 'deputy' || profile.role === 'counselor') return true;
  const {data: {user}} = await supabase.auth.getUser();
  const mine = await loadClasses(profile.school_id, {manager: false, teacherId: user?.id});
  return mine.some(c => c.id === classId);
}

export function classLoadError(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  if (/row-level security|permission denied|42501/i.test(message)) {
    return 'تعذر قراءة الفصول من قاعدة البيانات. على الإدارة تنفيذ ملف 046_classes_read_fix.sql في Supabase.';
  }
  if (/fetch|network|timeout/i.test(message)) return 'تعذر تحميل الفصول. تحقق من الإنترنت.';
  return 'تعذر تحميل الفصول';
}
