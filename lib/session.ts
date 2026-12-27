import type {SupabaseClient, User} from '@supabase/supabase-js';
import {isOffline, readProfile, type CachedProfile} from './offline';

export type LoadedProfile = CachedProfile & {active?: boolean};
export type SessionState =
  | {state: 'ok'; user: User; profile: LoadedProfile}
  | {state: 'cached'; profile: CachedProfile} // تعذر الوصول إلى الخادم، ومعنا آخر ملف محفوظ لصاحب الجهاز
  | {state: 'signed-out'}
  | {state: 'password'} // كلمة مرور مؤقتة يجب تغييرها
  | {state: 'no-school'; user: User} // الخادم أكد أن الحساب بلا مدرسة
  | {state: 'unreachable'};

/** هل على الجهاز جلسة دخول محفوظة؟ (localStorage أو الكوكيز) */
function hasStoredSession(): boolean {
  const key = /^sb-.+-auth-token/;
  try {
    if (Object.keys(localStorage).some(k => key.test(k))) return true;
    return document.cookie.split('; ').some(c => key.test(c));
  } catch { return false; }
}

/**
 * حالة الدخول وملف المستخدم. انقطاع الشبكة أو تعطل الخادم لا يعني أن المستخدم خرج،
 * ولا أن حسابه بلا مدرسة: نستخدم آخر ملف محفوظ، أو نقول إن الخادم غير متاح.
 */
export async function loadSession(db: SupabaseClient): Promise<SessionState> {
  const cached = readProfile();
  const fallback = (userId?: string): SessionState =>
    cached && (!userId || cached.userId === userId) ? {state: 'cached', profile: cached.p} : {state: 'unreachable'};
  if (isOffline()) return hasStoredSession() ? fallback() : {state: 'signed-out'};
  try {
    const {data: {user}, error} = await db.auth.getUser();
    if (!user) {
      // خطأ شبكة أو خادم (بلا رمز، أو 5xx): الجلسة ما زالت محفوظة.
      const down = error && (error.name === 'AuthRetryableFetchError' || (error.status ?? 0) >= 500);
      return down && hasStoredSession() ? fallback() : {state: 'signed-out'};
    }
    if (user.user_metadata?.must_change_password) return {state: 'password'};
    // عمود solo من ملف 061. إن لم يُنفَّذ بعد نقرأ الملف بدونه حتى لا يتوقف دخول المدارس القائمة.
    let {data, error: e} = await db.from('profiles').select('role,school_id,active,schools(name,school_type,solo)').eq('user_id', user.id).maybeSingle();
    if (e && /solo/i.test(e.message ?? '')) {
      ({data, error: e} = await db.from('profiles').select('role,school_id,active,schools(name,school_type)').eq('user_id', user.id).maybeSingle());
    }
    if (e) return fallback(user.id);
    return data ? {state: 'ok', user, profile: data as unknown as LoadedProfile} : {state: 'no-school', user};
  } catch { return hasStoredSession() ? fallback() : {state: 'signed-out'}; }
}

/** رقم المستخدم لتسجيل عمله، حتى لو انتهت الجلسة والجهاز بلا اتصال. */
export async function currentUserId(db: SupabaseClient): Promise<string | null> {
  if (isOffline()) return hasStoredSession() ? readProfile()?.userId ?? null : null;
  const {data: {session}} = await db.auth.getSession();
  // جلسة منتهية تعذر تجديدها لضعف الشبكة: صاحبها ما زال على هذا الجهاز.
  return session?.user.id ?? (hasStoredSession() ? readProfile()?.userId ?? null : null);
}
