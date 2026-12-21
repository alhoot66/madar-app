import {supabase} from './supabase';

// اسم الدالة على Supabase. «super-responder» هو الاسم التلقائي الذي تعطيه لوحة Supabase
// إن رُفعت الدالة من المحرر دون تغيير اسمها، فنجربه إن لم توجد الدالة بالاسم الأصلي.
const NAMES = ['bulk-create-staff', 'super-responder', 'dynamic-processor'];

/** يستدعي دالة إنشاء حسابات المعلمين والوكلاء والمرشدين. */
type Reply = {data: {results?: unknown[]} | null; error: unknown};

export async function invokeCreateStaff(body: {staff: {full_name: string; email: string; role: string}[]}): Promise<Reply> {
  let last: Reply | undefined;
  for (const name of NAMES) {
    last = await supabase().functions.invoke<{results?: unknown[]}>(name, {body});
    const status = (last.error as {context?: Response} | null)?.context?.status;
    // نجرب الاسم التالي فقط إن لم توجد الدالة (404) أو تعذر الوصول إليها أصلًا.
    if (!last.error || (status !== undefined && status !== 404)) return last;
  }
  return last!;
}
