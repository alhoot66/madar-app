import type {SupabaseClient} from '@supabase/supabase-js';
import {loadTeacherTimetable, type TeacherTimetable} from './teacher-timetable';

const cacheKey = (teacherId: string) => `madar_timetable_${teacherId}`;

type Cached = {
  slots: TeacherTimetable['slots'];
  classes: [string, {id: string; name: string; stage?: string | null}][];
  subjects: [string, string][];
  blocked: string[];
};

export function readCachedTimetable(teacherId: string): TeacherTimetable | null {
  try {
    const raw = JSON.parse(localStorage.getItem(cacheKey(teacherId)) || 'null') as Cached | null;
    if (!raw) return null;
    return {slots: raw.slots, classes: new Map(raw.classes), subjects: new Map(raw.subjects), blocked: new Set(raw.blocked)};
  } catch { return null; }
}

function writeCachedTimetable(teacherId: string, data: TeacherTimetable) {
  try {
    const cached: Cached = {slots: data.slots, classes: [...data.classes], subjects: [...data.subjects], blocked: [...data.blocked]};
    localStorage.setItem(cacheKey(teacherId), JSON.stringify(cached));
  } catch { /* الذاكرة ممتلئة */ }
}

/** يقرأ الجدول من قاعدة البيانات مباشرة، ويحفظ آخر نسخة للعمل دون اتصال. */
export async function fetchTeacherTimetable(db: SupabaseClient, teacherId: string): Promise<TeacherTimetable> {
  const data = await loadTeacherTimetable(db, teacherId);
  writeCachedTimetable(teacherId, data);
  return data;
}

/** يعيد التحميل عند أي تغيير في جدول هذا المعلم. الفلتر يحترم الصفوف، وRLS يمنع صفوف غيره. */
export function subscribeTeacherTimetable(db: SupabaseClient, teacherId: string, onChange: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const bump = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(onChange, 400);
  };
  const channel = db.channel(`timetable-live-${teacherId}`)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'timetable', filter: `teacher_id=eq.${teacherId}`}, bump)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'teacher_blocked_periods', filter: `teacher_id=eq.${teacherId}`}, bump)
    .subscribe();
  const onOnline = () => onChange();
  const onVisible = () => { if (document.visibilityState === 'visible') onChange(); };
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    if (timer) clearTimeout(timer);
    window.removeEventListener('online', onOnline);
    document.removeEventListener('visibilitychange', onVisible);
    db.removeChannel(channel);
  };
}
