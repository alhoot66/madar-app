'use client';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import {appHome} from '../../lib/roles';
import {cacheProfile} from '../../lib/offline';
import {loadSession, type LoadedProfile} from '../../lib/session';
import {readSchoolLink} from '../../lib/school-link';
import {IS_TEACHER_APP} from '../../lib/variant';

// إذا سجّل المدير مدرسته وكان التفعيل بالبريد مطلوبًا، نكمل التسجيل عند أول دخول.
async function finishPendingRegistration(): Promise<boolean> {
  let pending: {schoolName: string; principal: string; phone: string; email: string; type: string} | null = null;
  try { pending = JSON.parse(localStorage.getItem('madar_pending_school') || 'null'); } catch {}
  if (!pending) return false;
  const {error} = await supabase().rpc('register_school', {
    p_school_name: pending.schoolName, p_principal_name: pending.principal, p_phone: pending.phone, p_email: pending.email, p_school_type: pending.type,
  });
  if (error) return false;
  try { localStorage.removeItem('madar_pending_school'); } catch {}
  return true;
}

// إذا انضم المعلم برمز دعوة وكان التفعيل بالبريد مطلوبًا، نكمل الانضمام عند أول دخول.
// يعيد: null إن لم توجد دعوة معلّقة، أو '' عند النجاح، أو رسالة الخطأ عند الفشل.
async function finishPendingJoin(): Promise<string | null> {
  let code: string | null = null;
  try { code = localStorage.getItem('madar_pending_join'); } catch {}
  if (!code) return null;
  const {error} = await supabase().rpc('join_school', {p_code: code});
  try { localStorage.removeItem('madar_pending_join'); } catch {}
  return error ? (error.message || 'تعذر الانضمام') : '';
}

export default function Dashboard() {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<LoadedProfile | null>(null);
  const [down, setDown] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    setDown(false);
    (async () => {
      const db = supabase();
      let s = await loadSession(db);
      if (s.state === 'signed-out') { router.replace('/login'); return; }
      // حساب أنشأه المدير بكلمة مرور مؤقتة: يغيّرها صاحبه أولًا.
      if (s.state === 'password') { router.replace('/change-password'); return; }
      if (s.state === 'no-school') {
        const {user} = s;
        if (await finishPendingRegistration()) s = await loadSession(db);
        if (s.state === 'no-school') {
          const joinResult = await finishPendingJoin();
          if (joinResult === '') s = await loadSession(db);
          // فشل الانضمام بالرمز: نعيد المعلم إلى صفحة الانضمام مع السبب، لا إلى تسجيل مدرسة جديدة.
          else if (joinResult !== null) { router.replace(`/join?error=${encodeURIComponent(joinResult)}`); return; }
        }
        if (s.state === 'no-school') {
          // دخل برابط المدرسة ولم يوافق عليه المدير بعد (أو انتقل اسمه إلى جوال آخر): يعود إلى صفحة اختيار الاسم.
          if (user.is_anonymous || (IS_TEACHER_APP && readSchoolLink())) { router.replace('/s'); return; }
          // وكيل أو مرشد سجّل من صفحة الدخول وينتظر موافقة المدير (059).
          const {data: signup} = await db.rpc('my_staff_signup');
          if (['pending', 'rejected'].includes((signup as {status?: string} | null)?.status ?? '')) { router.replace('/register-staff'); return; }
          // حساب بلا مدرسة: في «مدار للمعلمين» ينضم برمز الدعوة، وفي غيره يسجّل مدرسة جديدة.
          router.replace(IS_TEACHER_APP ? '/join' : '/register'); return;
        }
      }
      if (!active) return;
      if (s.state !== 'ok' && s.state !== 'cached') { setDown(true); return; }
      const p: LoadedProfile = s.profile;
      if (s.state === 'ok') cacheProfile(s.user.id, p);
      // كل دور يذهب إلى واجهته: المعلم إلى واجهة المعلم، والمدير والوكيل إلى واجهة الإدارة.
      if (p.active !== false) { router.replace(appHome(p.role)); return; }
      setProfile(p); setReady(true);
    })().catch(() => { if (active) setDown(true); });
    return () => { active = false; };
  }, [router, attempt]);

  if (down) return (
    <main style={{maxWidth: 420, margin: '10vh auto', padding: 28, background: 'white', borderRadius: 18, textAlign: 'center'}}>
      <h1 style={{marginTop: 0}}>تعذر الاتصال</h1>
      <p role="alert">حسابك سليم، لكن لم نصل إلى الخادم. تأكد من الإنترنت ثم حاول مرة أخرى.</p>
      <button type="button" onClick={() => setAttempt(n => n + 1)} style={{padding: '12px 22px'}}>حاول مرة أخرى</button>
    </main>
  );
  if (!ready) return <main style={{padding: 28}}>جارٍ التحقق من صلاحيات الدخول...</main>;
  if (profile && profile.active === false) return (
    <main style={{maxWidth: 420, margin: '10vh auto', padding: 28, background: 'white', borderRadius: 18, textAlign: 'center'}}>
      <h1 style={{marginTop: 0}}>الحساب موقوف</h1>
      <p>أوقفت إدارة المدرسة هذا الحساب. تواصل مع المدير لإعادة تفعيله.</p>
      <button onClick={async () => { await supabase().auth.signOut(); router.replace('/login'); }}>تسجيل الخروج</button>
    </main>
  );
  return <main style={{padding: 28}}>جارٍ فتح واجهتك...</main>;
}
