import {combineChunks, createBrowserClient, deleteChunks, stringFromBase64URL} from '@supabase/ssr';
import {createClient, type SupabaseClient} from '@supabase/supabase-js';
import {IS_TEACHER_APP} from './variant';

// جلسات المعلمين السابقة محفوظة في الكوكيز: نقرؤها مرة وننقلها إلى localStorage حتى لا يُطلب منهم الدخول من جديد.
const cookie = (name: string) => document.cookie.split('; ').find(c => c.startsWith(`${name}=`))?.slice(name.length + 1);
const dropCookie = (name: string) => { document.cookie = `${name}=; path=/; max-age=0`; };
const teacherStorage = {
  async getItem(key: string): Promise<string | null> {
    const saved = localStorage.getItem(key);
    if (saved) return saved;
    try {
      const raw = await combineChunks(key, cookie);
      if (!raw) return null;
      const value = raw.startsWith('base64-') ? stringFromBase64URL(raw.slice(7)) : decodeURIComponent(raw);
      localStorage.setItem(key, value);
      await deleteChunks(key, cookie, dropCookie);
      return value;
    } catch { return null; }
  },
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
  async removeItem(key: string) {
    localStorage.removeItem(key);
    await deleteChunks(key, cookie, dropCookie);
  },
};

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
  const auth = {persistSession: true, autoRefreshToken: true, detectSessionInUrl: false};
  client = process.env.NEXT_PUBLIC_DESKTOP === '1' ? createClient(url, key, {auth})
    : IS_TEACHER_APP && typeof window !== 'undefined' ? createClient(url, key, {auth: {...auth, storage: teacherStorage}})
    : createBrowserClient(url, key);
  return client;
}
