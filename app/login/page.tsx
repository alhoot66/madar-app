'use client';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {SCHOOL_SIGNUP_OPEN, SOLO_SIGNUP_OPEN} from '../../lib/school-signup';
import {LOGO_SRC} from '../../lib/variant';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {authError} from '../../lib/auth-error';
import {loginNumberFromHash, toLoginEmail} from '../../lib/login-number';
import {readSchoolLink} from '../../lib/school-link';
import {ContactLine} from '../_components/ContactButton';
import {PasswordField} from '../_components/PasswordField';
import {APP_VERSION, DESIGN_CREDIT, IS_PRINCIPAL_APP, IS_TEACHER_APP} from '../../lib/variant';

// شاشة الدخول من تصميم المستخدم (2026-12-20). أُزيل منها شعارا الوزارة والرؤية ومربع «إدارة التعليم»
// بموافقته (2026-12-26): مدار غير تابع للوزارة، فلا تُعاد إلا بإذن رسمي.
const C = {dark: 'var(--d-side)', mid: 'var(--d-mid)', main: 'var(--d-main)', mainHover: 'var(--d-hover)', text: '#334155', muted: '#64748b', line: '#e2e8f0', soft: '#f8fafc'};
const SUBTITLE = IS_TEACHER_APP ? 'بوابة المعلمين' : IS_PRINCIPAL_APP ? 'بوابة الإدارة المدرسية' : 'بوابة الإدارة المدرسية والمعلمين';

const input: React.CSSProperties = {width: '100%', boxSizing: 'border-box', padding: '12px 14px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 15, fontFamily: 'inherit'};
const label: React.CSSProperties = {display: 'block', marginBottom: 6, color: C.text, fontSize: 14, fontWeight: 600};

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [hover, setHover] = useState(false);
  const [hasLink, setHasLink] = useState(false);
  const router = useRouter();
  useEffect(() => {
    setHasLink(Boolean(readSchoolLink()));
    // رسالة بيانات الدخول فيها الرابط ومعه رقم الدخول: /login#482915
    const n = loginNumberFromHash(window.location.hash);
    if (n) setEmail(n);
  }, []);

  async function login(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const {error} = await supabase().auth.signInWithPassword({email: toLoginEmail(email), password});
      if (error) throw error;
      router.push('/dashboard');
    } catch (err) { setError(authError(err, 'تعذر الدخول. حاول مرة أخرى.')); }
    finally { setBusy(false); }
  }

  return (
    <div style={{position: 'fixed', inset: 0, overflowY: 'auto', background: `linear-gradient(135deg, ${C.dark} 0%, ${C.mid} 100%)`, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px 20px calc(20px + var(--float-space, 0px))', boxSizing: 'border-box', fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif"}}>
      <main style={{background: 'white', width: '100%', maxWidth: 480, borderRadius: 16, boxShadow: '0 15px 35px rgba(0,0,0,0.25)', overflow: 'hidden', margin: 'auto'}}>
        <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '20px 24px', background: C.soft, borderBottom: `1px solid ${C.line}`}}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO_SRC} alt="شعار مدار" style={{height: 90, maxWidth: '100%', objectFit: 'contain', borderRadius: 10}}/>
          <div style={{fontSize: 13, color: C.text, textAlign: 'center'}}>نظام مدرسي مستقل</div>
        </div>

        <div style={{padding: '30px 28px'}}>
          <h1 style={{textAlign: 'center', color: C.dark, margin: '0 0 6px', fontSize: 22}}>نظام مدار المدرسي</h1>
          <p style={{textAlign: 'center', color: C.muted, fontSize: 14, margin: '0 0 24px'}}>{SUBTITLE}</p>
          <form onSubmit={login}>
            <div style={{marginBottom: 18}}>
              <label htmlFor="email" style={label}>البريد الإلكتروني أو رقم الدخول</label>
              <input id="email" type="text" inputMode="email" autoComplete="username" autoCapitalize="none" required placeholder="أدخل البريد أو رقم الدخول" value={email} onChange={e => setEmail(e.target.value)} style={input}/>
            </div>
            <div style={{marginBottom: 18}}>
              <label htmlFor="password" style={label}>كلمة المرور</label>
              <PasswordField id="password" required autoComplete="current-password" placeholder="أدخل كلمة المرور" value={password} onChange={setPassword} style={input}/>
            </div>
            <button disabled={busy} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
              style={{width: '100%', padding: 13, background: hover ? C.mainHover : C.main, color: 'white', border: 'none', borderRadius: 8, fontSize: 16, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer'}}>
              {busy ? 'جارٍ الدخول' : 'تسجيل الدخول'}
            </button>
            {error && <p role="alert" style={{color: '#b91c1c', margin: '12px 0 0'}}>{error}</p>}
          </form>
          <p style={{textAlign: 'center', margin: '16px 0 0', fontSize: 14}}><Link href="/forgot-password" style={{color: C.main, fontWeight: 700}}>نسيت كلمة المرور؟</Link></p>
          <p style={{textAlign: 'center', margin: '18px 0 0', fontSize: 14, color: C.text, lineHeight: 2}}>
            {IS_TEACHER_APP && <>معلم جديد؟ <Link href="/register-staff" style={{color: C.main, fontWeight: 700}}>تسجيل جديد باسم مدرستك</Link><br/>{SOLO_SIGNUP_OPEN && <>تبغى تجرب بدون مدرسة؟ <Link href="/register-solo" style={{color: C.main, fontWeight: 700}}>سجّل وحدك</Link><br/></>}</>}
            {IS_TEACHER_APP
              ? hasLink
                ? <>بلا بريد ولا كلمة مرور: <Link href="/s" style={{color: C.main, fontWeight: 700}}>ادخل باختيار اسمك</Link></>
                : 'ليس لديك بريد؟ افتح رابط مدرستك الذي أرسلته لك الإدارة، واختر اسمك.'
              : <>{IS_PRINCIPAL_APP ? 'وكيل أو مرشد؟' : 'معلم أو وكيل أو مرشد؟'} <Link href="/register-staff" style={{color: C.main, fontWeight: 700}}>سجّل حسابك</Link>
                {SCHOOL_SIGNUP_OPEN && <><br/>مدرسة جديدة؟ <Link href="/register" style={{color: C.main, fontWeight: 700}}>سجّل مدرستك</Link></>}</>}
          </p>
          <ContactLine color={C.main}/>
        </div>

        <div style={{textAlign: 'center', padding: 14, background: C.soft, borderTop: `1px solid ${C.line}`, fontSize: 12, color: C.muted, lineHeight: 1.8}}>
          جميع الحقوق محفوظة &copy; 2026 - نظام مدار
          <br/><span style={{display: 'block'}}>{DESIGN_CREDIT[0]}</span>
          <span style={{display: 'block'}}>{DESIGN_CREDIT[1]}</span>
          {APP_VERSION && <><br/>الإصدار {APP_VERSION}</>}
        </div>
      </main>
    </div>
  );
}
