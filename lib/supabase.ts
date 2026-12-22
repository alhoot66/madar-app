import {createBrowserClient} from '@supabase/ssr';
import {createClient, type SupabaseClient} from '@supabase/supabase-js';
import {IS_TEACHER_APP} from './variant';

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Configure Supabase environment variables');
  // برنامج سطح المكتب (Tauri) يفتح الصفحات من tauri://localhost حيث لا تُحفظ الكوكيز،
  // فتضيع جلسة الدخول ويعود المستخدم إلى صفحة الدخول. لذلك نحفظ الجلسة في localStorage هناك.
  // ورابط المعلمين على الجوال كذلك: متصفح الآيفون يحذف كوكيز الصفحات بعد 7 أيام من آخر زيارة،
  // فيُطلب من المعلم اختيار اسمه وموافقة المدير من جديد.
  client = process.env.NEXT_PUBLIC_DESKTOP === '1' || IS_TEACHER_APP
    ? createClient(url, key, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: false}})
    : createBrowserClient(url, key);
  return client;
}
