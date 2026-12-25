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

/** فصول مدرسة المستخدم. التصفية بالمدرسة احتياط فوق RLS، والجلب على دفعات حتى لا تُقطع القائمة. */
export async function loadClasses(schoolId: string): Promise<ClassRow[]> {
  return fetchPages<ClassRow>((from, to) =>
    supabase.from('classes').select('id,name,stage').eq('school_id', schoolId).order('stage').order('name').range(from, to),
  );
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

export function classLoadError(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  if (/row-level security|permission denied|42501/i.test(message)) {
    return 'تعذر قراءة الفصول من قاعدة البيانات. على الإدارة تنفيذ ملف 046_classes_read_fix.sql في Supabase.';
  }
  if (/fetch|network|timeout/i.test(message)) return 'تعذر تحميل الفصول. تحقق من الإنترنت.';
  return 'تعذر تحميل الفصول';
}
