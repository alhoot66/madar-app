'use client';
import {useCallback, useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {SOLO_SIGNUP_OPEN} from '../../lib/school-signup';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {authError} from '../../lib/auth-error';
import {isLoginEmail} from '../../lib/login-number';
import {principalTheme as t} from '../../lib/theme';
import {choiceLabel, splitChoice, STAFF_CHOICES, type StaffChoice} from '../../lib/roles';
import {IS_PRINCIPAL_APP, IS_TEACHER_APP} from '../../lib/variant';
import {AuthBrand} from '../_components/AuthBrand';
import {PasswordField} from '../_components/PasswordField';

type School = {id: string; name: string; school_type: string | null};
type Status = {status: 'none' | 'pending' | 'rejected' | 'approved'; name?: string; num?: number; school?: string; school_type?: string | null};
// «مدار للمعلمين» لتسجيل المعلم فقط، و«مدار للإدارة» للوكيل والمرشد.
const CHOICES: StaffChoice[] = IS_TEACHER_APP ? ['teacher'] : IS_PRINCIPAL_APP ? STAFF_CHOICES.filter(c => c !== 'teacher') : STAFF_CHOICES;
const TITLE = IS_TEACHER_APP ? 'تسجيل معلم' : IS_PRINCIPAL_APP ? 'تسجيل وكيل أو مرشد' : 'تسجيل حساب';

/** تسجيل المعلم والوكيل والمرشد الطلابي من صفحة الدخول (ملفا 059 و060). لا يرى أي بيانات حتى يوافق المدير. */
export default function RegisterStaff() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [signedInAs, setSignedInAs] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({status: 'none'});
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<School[] | null>(null);
  const [school, setSchool] = useState<School | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState<StaffChoice | ''>(IS_TEACHER_APP ? 'teacher' : '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const girls = (school?.school_type ?? status.school_type) === 'girls';

  const check = useCallback(async () => {
    const db = supabase();
    const {data: {session}} = await db.auth.getSession();
    const mail = session?.user.email || null;
    setSignedInAs(mail);
    if (!mail) return;
    const {data, error} = await db.rpc('my_staff_signup');
    if (error || !data) return;
    const st = data as Status;
    if (st.status === 'approved') router.replace('/dashboard'); else setStatus(st);
  }, [router]);
  useEffect(() => { check().catch(() => {}).finally(() => setReady(true)); }, [check]);

  // أثناء الانتظار نسأل كل 5 ثوانٍ، فيدخل وحده فور موافقة المدير.
  const pending = status.status === 'pending';
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(() => { if (!document.hidden) check().catch(() => {}); }, 5000);
    return () => clearInterval(id);
  }, [pending, check]);

  useEffect(() => {
    const q = query.trim();
    if (school || q.length < 3) { setFound(null); return; }
    let live = true;
    const id = setTimeout(async () => {
      const {data, error} = await supabase().rpc('search_schools', {p_query: q});
      if (!live) return;
      if (error) setError(authError(error, 'تعذر البحث عن المدرسة. حاول مرة أخرى.')); else { setError(''); setFound((data ?? []) as School[]); }
    }, 350);
    return () => { live = false; clearTimeout(id); };
  }, [query, school]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!school) { setError('اكتب اسم المدرسة ثم اخترها من القائمة.'); return; }
    if (!role) { setError('اختر نوع الحساب.'); return; }
    if (isLoginEmail(email)) { setError('هذا النطاق محجوز لأرقام الدخول. اكتب بريدك الحقيقي.'); return; }
    setBusy(true);
    try {
      const db = supabase();
      if (!signedInAs) {
        const {data, error} = await db.auth.signUp({email: email.trim(), password});
        if (error) throw error;
        if (!data.session) throw new Error('هذا البريد مسجّل من قبل. ادخل به من صفحة الدخول.');
        setSignedInAs(data.user?.email ?? email.trim());
      }
      const {stage, duty} = splitChoice(role);
      const {data, error} = await db.rpc('request_staff_signup', {p_school: school.id, p_full_name: name, p_role: splitChoice(role).role, p_stage: stage ?? null, p_duty: duty ?? null});
      if (error) throw error;
      const st = data as Status;
      if (st.status === 'approved') router.replace('/dashboard'); else setStatus(st);
    } catch (err) { setError(authError(err, 'تعذر إرسال الطلب. حاول مرة أخرى.')); }
    finally { setBusy(false); }
  }

  async function signOut() {
    await supabase().auth.signOut();
    setSignedInAs(null); setStatus({status: 'none'});
  }

  const input: React.CSSProperties = {width: '100%', boxSizing: 'border-box', padding: 12, marginTop: 6, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16};
  const label: React.CSSProperties = {fontWeight: 700, fontSize: 15};
  const box: React.CSSProperties = {maxWidth: 460, margin: '6vh auto', padding: 28, background: 'white', borderRadius: 18, width: 'calc(100% - 32px)', boxSizing: 'border-box'};
  const textBtn: React.CSSProperties = {background: 'none', border: 0, padding: 0, color: t.primary, fontFamily: 'inherit', fontSize: 15, fontWeight: 700, textDecoration: 'underline', cursor: 'pointer'};

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  if (pending) return (
    <main style={{...box, textAlign: 'center'}}>
      <h1 style={{marginTop: 0, color: t.primary, fontSize: 24}}>وصل طلبك إلى {girls ? 'المديرة' : 'المدير'}</h1>
      <p style={{fontSize: 20, fontWeight: 700, margin: '8px 0'}}>{status.name}</p>
      <p style={{margin: '0 0 8px', color: '#4a6072'}}>{status.school}</p>
      <p style={{fontSize: 16}}>أخبر {girls ? 'المديرة' : 'المدير'} برقم طلبك: <b style={{fontSize: 22}}>{status.num}</b></p>
      <p role="status" style={{color: '#4a6072', lineHeight: 1.9}}>بعد الموافقة يفتح مدار وحده. تقدر تقفل الصفحة وتدخل لاحقًا ببريدك وكلمة مرورك.</p>
      <p style={{display: 'flex', justifyContent: 'center', gap: 20, margin: 0}}>
        <button type="button" onClick={() => setStatus({status: 'none'})} style={textBtn}>تعديل الطلب</button>
        <button type="button" onClick={signOut} style={textBtn}>تسجيل الخروج</button>
      </p>
    </main>
  );

  return (
    <main style={box}>
      <AuthBrand title={TITLE} subtitle="بعد التسجيل يصل طلبك إلى مدير المدرسة، وتدخل بعد موافقته."/>
      {status.status === 'rejected' && <p role="alert" style={{color: '#a12222'}}>لم تتم الموافقة على طلبك السابق. تأكد من البيانات أو راجع مدير المدرسة.</p>}
      <form onSubmit={submit} style={{display: 'grid', gap: 14}}>
        {school
          ? <div style={label}>المدرسة<div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 6, padding: 12, borderRadius: 10, background: t.soft}}>
              <span>{school.name}</span><button type="button" onClick={() => { setSchool(null); setQuery(''); }} style={textBtn}>تغيير</button></div></div>
          : <div>
              <label style={label}>المدرسة<input required value={query} onChange={e => setQuery(e.target.value)} placeholder="اكتب اسم المدرسة ثم اخترها" autoComplete="off" style={input}/></label>
              {found && <div style={{display: 'grid', gap: 6, marginTop: 8}}>
                {found.length === 0 && <small role="status" style={{color: '#a12222'}}>لم نجد مدرسة بهذا الاسم. اكتب جزءًا من الاسم فقط.</small>}
                {found.map(s => <button key={s.id} type="button" onClick={() => { setSchool(s); setError(''); }} style={{minHeight: 46, padding: '10px 14px', textAlign: 'start', borderRadius: 10, border: `1.5px solid ${t.primary}`, background: 'white', color: t.primary, fontFamily: 'inherit', fontSize: 15, fontWeight: 700, cursor: 'pointer'}}>{s.name}</button>)}
              </div>}
            </div>}
        <label style={label}>الاسم الكامل<input required minLength={5} maxLength={120} value={name} onChange={e => setName(e.target.value)} style={input}/></label>
        {!IS_TEACHER_APP && <label style={label}>نوع الحساب
          <select required value={role} onChange={e => setRole(e.target.value as StaffChoice)} style={input}>
            <option value="">اختر</option>
            {CHOICES.map(c => <option key={c} value={c}>{choiceLabel(c, girls)}</option>)}
          </select>
        </label>}
        {signedInAs
          ? <p style={{margin: 0, padding: '10px 14px', borderRadius: 12, background: t.soft, fontSize: 14}}>البريد: <b dir="ltr" style={{display: 'inline-block'}}>{signedInAs}</b>. <button type="button" onClick={signOut} style={{...textBtn, fontSize: 14}}>استخدم بريدًا آخر</button></p>
          : <>
              <label style={label}>البريد الإلكتروني<input required type="email" value={email} onChange={e => setEmail(e.target.value)} style={{...input, direction: 'ltr', textAlign: 'right'}}/></label>
              <div>
                <label htmlFor="staff-password" style={label}>كلمة المرور</label>
                <PasswordField id="staff-password" required autoComplete="new-password" minLength={8} value={password} onChange={setPassword} style={input}/>
              </div>
            </>}
        <button disabled={busy} style={{padding: 14, border: 0, borderRadius: 12, background: t.primary, color: 'white', fontFamily: 'inherit', fontSize: 16, fontWeight: 700}}>{busy ? 'جارٍ الإرسال' : 'إرسال الطلب'}</button>
        {error && <p role="alert" style={{color: '#a12222', margin: 0}}>{error}</p>}
      </form>
      {IS_TEACHER_APP && SOLO_SIGNUP_OPEN && <p style={{textAlign: 'center'}}>تبغى تجرب بدون مدرسة؟ <Link href="/register-solo">سجّل وحدك</Link></p>}
      <p style={{textAlign: 'center'}}>لديك حساب؟ <Link href="/login">تسجيل الدخول</Link></p>
    </main>
  );
}
