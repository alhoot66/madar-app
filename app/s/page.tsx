'use client';
import {useCallback, useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {themeFor} from '../../lib/theme';
import {linkError, takeSchoolLink} from '../../lib/school-link';
import {readProfile, isOffline} from '../../lib/offline';
import {IS_PRINCIPAL_APP} from '../../lib/variant';

// في موقع الإدارة: رابط الوكلاء والمرشدين (054). وفي غيره: رابط المعلمين (043). لكل منهما مفتاحه وأسماؤه.
const STAFF = IS_PRINCIPAL_APP;
const INFO_RPC = STAFF ? 'staff_link_info' : 'school_link_info';
const REQUEST_RPC = STAFF ? 'request_staff_join' : 'request_link_join';

type Teacher = {id: string; name: string};
type Info = {school: string; school_type: string | null; teachers: Teacher[]};
type Status = {status: 'none' | 'pending' | 'rejected' | 'approved'; name?: string; num?: number};

/**
 * رابط المدرسة: يختار المعلم (أو الوكيل والمرشد في موقع الإدارة) اسمه، ثم ينتظر موافقة المدير مرة واحدة.
 * بعدها يفتح الرابط نفسه على مدار مباشرة. لا رمز ولا بريد ولا كلمة مرور.
 */
export default function SchoolLink() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [picked, setPicked] = useState<Teacher | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    const t = takeSchoolLink();
    setToken(t);
    try {
      if (isOffline() && readProfile()) { router.replace(STAFF ? '/principal' : '/today'); return; }
      const db = supabase();
      let st: Status = {status: 'none'};
      const {data: {session}} = await db.auth.getSession();
      if (session) {
        // جلسة محفوظة لحساب حُذف (مثل جوال قديم استُبدل): نبدأ من جديد.
        const {error: userError} = await db.auth.getUser();
        if (userError && userError.status && userError.status < 500) await db.auth.signOut({scope: 'local'});
        else if (userError) throw userError;
        else {
          const {data, error} = await db.rpc('my_join_status');
          if (error) throw error;
          st = data as Status;
        }
      }
      if (st.status === 'approved') { router.replace('/dashboard'); return; }
      if (t) {
        const {data, error} = await db.rpc(INFO_RPC, {p_token: t});
        if (error) throw error;
        setInfo(data as Info | null);
      }
      setStatus(st);
    } catch (e) { setError(linkError(e as Error)); }
  }, [router]);
  useEffect(() => { load(); }, [load]);

  // أثناء الانتظار نسأل كل 5 ثوانٍ، فيدخل المعلم وحده فور موافقة المدير.
  const pending = status?.status === 'pending';
  useEffect(() => {
    if (!pending) return;
    const check = async () => {
      if (document.hidden) return;
      const {data, error} = await supabase().rpc('my_join_status');
      if (error || !data) return;
      const st = data as Status;
      if (st.status === 'approved') router.replace('/dashboard');
      else if (st.status !== 'pending') load();
    };
    const id = setInterval(check, 5000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', check); };
  }, [pending, router, load]);

  async function send() {
    if (!picked || !token || busy) return;
    setBusy(true); setError('');
    try {
      const db = supabase();
      const {data: {session}} = await db.auth.getSession();
      if (!session) {
        const {error} = await db.auth.signInAnonymously();
        if (error) throw error;
      }
      const {data, error} = await db.rpc(REQUEST_RPC, {p_token: token, p_record: picked.id});
      if (error) throw error;
      const st = data as Status;
      setPicked(null);
      if (st.status === 'approved') { router.replace('/dashboard'); return; }
      setStatus(st);
    } catch (e) { setError(linkError(e as Error)); }
    finally { setBusy(false); }
  }

  const girls = info?.school_type === 'girls';
  const t = themeFor(girls ? 'girls' : 'boys');
  const box: React.CSSProperties = {maxWidth: 480, margin: '4vh auto', padding: 24, background: 'white', borderRadius: 18, boxSizing: 'border-box'};
  const big: React.CSSProperties = {width: '100%', minHeight: 54, padding: '12px 16px', borderRadius: 12, border: `1.5px solid ${t.primary}`, background: 'white', color: t.primary, fontFamily: 'inherit', fontSize: 18, fontWeight: 700, cursor: 'pointer'};
  const solid: React.CSSProperties = {...big, background: t.primary, color: 'white'};
  const alert = error && <p role="alert" style={{color: '#a12222'}}>{error}</p>;

  if (!status) return (
    <main style={box}>
      {error ? <>{alert}<button type="button" onClick={load} style={solid}>حاول مرة أخرى</button></> : 'جارٍ التحميل...'}
    </main>
  );

  if (pending) return (
    <main style={{...box, textAlign: 'center'}}>
      <h1 style={{marginTop: 0, color: t.primary, fontSize: 24}}>وصل طلبك إلى {girls ? 'المديرة' : 'المدير'}</h1>
      <p style={{fontSize: 20, fontWeight: 700, margin: '8px 0'}}>{status.name}</p>
      <p role="status" style={{color: '#4a6072', lineHeight: 1.9}}>بعد الموافقة يفتح مدار وحده. تقدر تقفل الصفحة وترجع لها من الرابط نفسه.</p>
      {STAFF
        ? <p style={{fontSize: 16}}>أخبر {girls ? 'المديرة' : 'المدير'} برقم طلبك: <b style={{fontSize: 22}}>{status.num}</b></p>
        : <p style={{color: '#4a6072', fontSize: 14}}>رقم طلبك {status.num} (للتأكد فقط، لا تحتاج إلى كتابته)</p>}
      <button type="button" onClick={() => setStatus({status: 'none'})} style={{background: 'none', border: 0, color: t.primary, fontFamily: 'inherit', fontSize: 15, textDecoration: 'underline', cursor: 'pointer'}}>اخترت اسمًا بالخطأ؟ غيّره</button>
    </main>
  );

  if (!info) return (
    <main style={box}>
      <h1 style={{marginTop: 0, color: t.primary, fontSize: 24}}>الرابط غير صالح</h1>
      <p style={{lineHeight: 1.9}}>{token ? 'غيّرت إدارة المدرسة الرابط. اطلب منها الرابط الجديد.' : 'افتح رابط مدرستك الذي أرسلته لك الإدارة.'}</p>
      <Link href="/login" style={{color: t.primary, fontWeight: 700}}>الدخول بالبريد وكلمة المرور</Link>
    </main>
  );

  if (picked) return (
    <main style={{...box, textAlign: 'center'}}>
      <p style={{margin: 0, color: '#4a6072'}}>هل هذا اسمك؟</p>
      <h1 style={{color: t.primary, fontSize: 26}}>{picked.name}</h1>
      <div style={{display: 'grid', gap: 10}}>
        <button type="button" onClick={send} disabled={busy} style={solid}>{busy ? 'جارٍ الإرسال' : 'نعم، هذا أنا'}</button>
        <button type="button" onClick={() => { setPicked(null); setError(''); }} disabled={busy} style={big}>رجوع</button>
      </div>
      {alert}
    </main>
  );

  return (
    <main style={box}>
      <p style={{margin: 0, color: '#4a6072'}}>{info.school}</p>
      <h1 style={{margin: '4px 0 14px', color: t.primary, fontSize: 24}}>{girls ? 'اختاري اسمك' : 'اختر اسمك'}</h1>
      {status.status === 'rejected' && <p role="alert" style={{color: '#a12222'}}>لم تتم الموافقة على الطلب السابق ({status.name}). اختر اسمك الصحيح أو راجع الإدارة.</p>}
      <div style={{display: 'grid', gap: 10}}>
        {info.teachers.map(x => <button key={x.id} type="button" onClick={() => setPicked(x)} style={big}>{x.name}</button>)}
      </div>
      <p style={{color: '#4a6072', lineHeight: 1.9, marginBottom: 0}}>لم تجد اسمك؟ اطلب من الإدارة إضافته، وإن كان لديك بريد وكلمة مرور فـ<Link href="/login" style={{color: t.primary, fontWeight: 700}}>ادخل بهما</Link>.</p>
      {alert}
    </main>
  );
}
