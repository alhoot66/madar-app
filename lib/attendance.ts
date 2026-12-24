import type {SupabaseClient} from '@supabase/supabase-js';
import type {PeriodRow} from './offline';

type Daily = {student_id: string; status: string; reason: string | null};
type Failure = {message: string};

/** حالة اليوم كما تُشتق من الحصص: حالة أول حصة مرصودة. */
function firstStatus(periods: Map<number, string> | undefined): string | undefined {
  return periods?.size ? periods.get(Math.min(...periods.keys())) : undefined;
}

/**
 * يحفظ غياب الحصص، ويحدّث الغياب اليومي (للتقارير ورسائل أولياء الأمور) من أول حصة مرصودة.
 * ما سجّلته الإدارة بيدها لليوم (غياب، انصراف مبكر...) لا يُغيَّر: نعرفه لأنه لا يطابق ما اشتُق من الحصص، أو له سبب.
 * نقرأ الحالة من الخادم وقت الحفظ، فلا تضر صفحة مفتوحة من قبل، ولا نعيد كتابة صف لم يتغير.
 */
export async function savePeriods(db: SupabaseClient, rows: PeriodRow[]): Promise<{error: Failure | null}> {
  const byDay = new Map<string, PeriodRow[]>();
  for (const r of rows) byDay.set(r.day, [...(byDay.get(r.day) ?? []), r]);
  for (const [day, dayRows] of byDay) {
    const ids = [...new Set(dayRows.map(r => r.student_id))];
    for (let i = 0; i < ids.length; i += 80) {
      const chunk = new Set(ids.slice(i, i + 80));
      const {error} = await saveChunk(db, day, dayRows.filter(r => chunk.has(r.student_id)), [...chunk]);
      if (error) return {error};
    }
  }
  return {error: null};
}

async function saveChunk(db: SupabaseClient, day: string, rows: PeriodRow[], ids: string[]): Promise<{error: Failure | null}> {
  const [p, a] = await Promise.all([
    db.from('period_attendance').select('student_id,period,status').eq('day', day).in('student_id', ids),
    db.from('attendance').select('student_id,status,reason').eq('day', day).in('student_id', ids),
  ]);
  if (p.error || a.error) return {error: p.error ?? a.error};

  const periods = new Map<string, Map<number, string>>();
  const put = (id: string, n: number, status: string) => periods.set(id, (periods.get(id) ?? new Map<number, string>()).set(n, status));
  for (const r of (p.data ?? []) as {student_id: string; period: number; status: string}[]) put(r.student_id, r.period, r.status);
  const before = new Map(ids.map(id => [id, firstStatus(periods.get(id))]));
  for (const r of rows) put(r.student_id, r.period, r.status);

  const daily = new Map(((a.data ?? []) as Daily[]).map(r => [r.student_id, r]));
  const changed = ids.flatMap(id => {
    const old = daily.get(id), status = firstStatus(periods.get(id))!;
    if (old && (old.reason || old.status !== before.get(id) || old.status === status)) return [];
    const {school_id, recorded_by} = rows.find(r => r.student_id === id)!;
    return [{school_id, student_id: id, day, status, recorded_by, reason: null}];
  });

  // اليومي أولًا: لو انقطع الاتصال بينهما فإعادة المحاولة تعطي النتيجة نفسها.
  if (changed.length) {
    const {error} = await db.from('attendance').upsert(changed, {onConflict: 'student_id,day'});
    if (error) return {error};
  }
  const {error} = await db.from('period_attendance').upsert(rows, {onConflict: 'student_id,day,period'});
  return {error};
}
