import type {SupabaseClient} from '@supabase/supabase-js';
import {splitChoice, type StaffChoice} from './roles';

export type NamedResult = {full_name: string; status: 'added' | 'exists'; role: string};

/** إضافة وكلاء ومرشدين بالاسم فقط (ملف 054). يدخلون لاحقًا برابط الإدارة بعد موافقة المدير على كل واحد. */
export async function addStaffByName(db: SupabaseClient, rows: {full_name: string; role: StaffChoice}[]): Promise<{results: NamedResult[]; error: string}> {
  const {data, error} = await db.rpc('add_staff_records', {p_staff: rows.map(r => ({full_name: r.full_name, ...splitChoice(r.role)}))});
  if (error) return {results: [], error: /add_staff_records|schema cache/i.test(error.message) ? 'نفّذ ملف 054 في Supabase أولًا.' : /[\u0600-\u06FF]/.test(error.message) ? error.message : 'تعذرت الإضافة. حاول مرة أخرى.'};
  return {results: (data ?? []) as NamedResult[], error: ''};
}
