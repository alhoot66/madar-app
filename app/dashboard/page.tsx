'use client';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import {homeFor} from '../../lib/roles';
import {readProfile, isOffline} from '../../lib/offline';
import {readSchoolLink} from '../../lib/school-link';
import {IS_TEACHER_APP} from '../../lib/variant';

type Profile = {role: string; school_id: string; active: boolean; schools: {name: string; school_type: string | null} | null};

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
  const [profile, setProfile] = useState<Profile | null>(null);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const db = supabase();
        const {data: {user}} = await db.auth.getUser();
        if (!user) { router.replace('/login'); return; }
        // حساب أنشأه المدير بكلمة مرور مؤقتة: يغيّرها صاحبه أولًا.
        if (user.user_metadata?.must_change_password) { router.replace('/change-password'); return; }
        const load = () => db.from('profiles').select('role,school_id,active,schools(name,school_type)').eq('user_id', user.id).single();
        let {data, error} = await load();
        if ((error || !data) && await finishPendingRegistration()) ({data, error} = await load());
        if (error || !data) {
          const joinResult = await finishPendingJoin();
          if (joinResult === '') ({data, error} = await load());
          // فشل الانضمام بالرمز: نعيد المعلم إلى صفحة الانضمام مع السبب، لا إلى تسجيل مدرسة جديدة.
          else if (joinResult !== null) { router.replace(`/join?error=${encodeURIComponent(joinResult)}`); return; }
        }
        // دخل برابط المدرسة ولم يوافق عليه المدير بعد (أو انتقل اسمه إلى جوال آخر): يعود إلى صفحة اختيار الاسم.
        if ((error || !data) && (user.is_anonymous || (IS_TEACHER_APP && readSchoolLink()))) { router.replace('/s'); return; }
        // حساب بلا مدرسة: في «مدار للمعلمين» ينضم برمز الدعوة، وفي غيره يسجّل مدرسة جديدة.
        if (error || !data) { router.replace(IS_TEACHER_APP ? '/join' : '/register'); return; }
        if (!active) return;
        const p = data as unknown as Profile;
        // كل دور يذهب إلى واجهته: المعلم إلى واجهة المعلم، والمدير والوكيل إلى واجهة الإدارة.
        if (p.active !== false) { router.replace(homeFor(p.role)); return; }
        setProfile(p); setReady(true);
      } catch { router.replace(readProfile() && isOffline() ? '/today' : '/login'); }
    })();
    return () => { active = false; };
  }, [router]);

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
