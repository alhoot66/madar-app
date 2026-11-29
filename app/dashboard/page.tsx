'use client';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {themeFor} from '../../lib/theme';
import {applyTheme} from '../../lib/applyTheme';
import {readProfile, isOffline} from '../../lib/offline';

const modules: {name: string; href?: string}[] = [
  {name: 'اليوم', href: '/today'},
  {name: 'الطلاب والسلوك والمواظبة', href: '/classes'},
  {name: 'تقارير الغياب', href: '/classes'},
  {name: 'جدول حصصي', href: '/timetable'},
  {name: 'الدرجات والكشوف'},
  {name: 'الاعتمادات والتوقيعات'},
];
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
        const load = () => db.from('profiles').select('role,school_id,active,schools(name,school_type)').eq('user_id', user.id).single();
        let {data, error} = await load();
        if ((error || !data) && await finishPendingRegistration()) ({data, error} = await load());
        if (error || !data) {
          const joinResult = await finishPendingJoin();
          if (joinResult === '') ({data, error} = await load());
          // فشل الانضمام بالرمز: نعيد المعلم إلى صفحة الانضمام مع السبب، لا إلى تسجيل مدرسة جديدة.
          else if (joinResult !== null) { router.replace(`/join?error=${encodeURIComponent(joinResult)}`); return; }
        }
        if (error || !data) { router.replace('/register'); return; }
        if (!active) return;
        // «اليوم» هي الصفحة الرئيسية؛ اللوحة الكاملة تُفتح بـ ?menu=1.
        if (data.active !== false && !window.location.search.includes('menu=1')) { router.replace('/today'); return; }
        applyTheme((data as unknown as Profile).schools?.school_type as 'boys' | 'girls' | null);
        setProfile(data as unknown as Profile); setReady(true);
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
  const t = themeFor(profile?.schools?.school_type as 'boys' | 'girls' | null);
  const girls = profile?.schools?.school_type === 'girls';
  const roleLabel = profile?.role === 'admin' ? (girls ? 'المديرة' : 'المدير') : profile?.role === 'deputy' ? (girls ? 'الوكيلة' : 'الوكيل') : (girls ? 'المعلمة' : 'المعلم');

  return (
    <main style={{maxWidth: 950, margin: 'auto', padding: 30}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '22px 24px'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12}}>
          <h1 style={{margin: 0}}>لوحة مَدَار</h1>
          <span style={{padding: '6px 14px', borderRadius: 999, background: t.accent, color: t.primaryDark, fontWeight: 700}}>{roleLabel}</span>
        </div>
        <p style={{margin: '8px 0 0', fontSize: 18}}>{profile?.schools?.name || 'مدرستك'}</p>
      </div>
      <p>الغياب والسلوك وتقارير الغياب متاحة من «الفصول والطلاب». الأقسام الأخرى قيد التطوير.</p>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: 14}}>
        {modules.map(m => m.href
          ? <Link key={m.name} href={m.href} style={{padding: 22, background: 'white', borderRadius: 14, color: t.primary, textDecoration: 'none'}}><h3>{m.name}</h3><small>متاح</small></Link>
          : <section key={m.name} style={{padding: 22, background: 'white', borderRadius: 14, color: t.primary, opacity: 0.7}}><h3>{m.name}</h3><small>قيد التطوير</small></section>)}
      </div>
      <Link href="/classes" style={{display: 'block', marginTop: 24, padding: 16, textAlign: 'center', background: 'white', color: t.primary, border: `1.5px solid ${t.primary}`, borderRadius: 14, textDecoration: 'none', fontWeight: 700}}>الفصول والطلاب</Link>
      <Link href="/admin" style={{display: 'block', marginTop: 12, padding: 16, textAlign: 'center', background: t.primary, color: 'white', borderRadius: 14, textDecoration: 'none', fontWeight: 700}}>قسم الإدارة</Link>
      <Link href="/account" style={{display: 'block', marginTop: 20, textAlign: 'center', color: t.primary}}>الحساب وحذف البيانات</Link>
      <Link href="/privacy" style={{display: 'block', marginTop: 8, textAlign: 'center', color: t.primary}}>سياسة الخصوصية</Link>
      <button style={{marginTop: 28}} onClick={async () => { await supabase().auth.signOut(); router.replace('/login'); }}>تسجيل الخروج</button>
    </main>
  );
}
