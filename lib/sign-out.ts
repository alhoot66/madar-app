import {supabase} from './supabase';

/** تسجيل الخروج. من دخل برابط المدرسة ليس له بريد يعود به، فنسأله أولًا. يعيد false إن تراجع. */
export async function confirmSignOut(): Promise<boolean> {
  const db = supabase();
  const {data: {session}} = await db.auth.getSession();
  if (session?.user.is_anonymous && !confirm('إذا خرجت ستحتاج إلى اختيار اسمك وموافقة المدير مرة أخرى. هل تريد الخروج؟')) return false;
  await db.auth.signOut();
  return true;
}
