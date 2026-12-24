import {createClient} from '@supabase/supabase-js';
import {TEACHER_WEB} from './variant';

/** عميل مؤقت لاستعادة كلمة المرور: لا يحفظ جلسة ولا يمس الدخول الحالي، ورابطه يعمل من أي جهاز. */
export function recoveryClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: 'implicit', storageKey: 'madar-recovery'},
  });
}

/** رابط المعلمين هو المسموح به في إعدادات Supabase، والصفحة نفسها تخدم الإدارة والمعلمين وبرامج سطح المكتب. */
export const RESET_URL = `${TEACHER_WEB}/reset-password`;
