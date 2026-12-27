'use client';
import {useState} from 'react';
import Link from 'next/link';
import {authError} from '../../lib/auth-error';
import {isLoginEmail, loginNumber, toLoginEmail} from '../../lib/login-number';
import {RESET_URL, recoveryClient} from '../../lib/recovery';
import {IS_PRINCIPAL_APP, IS_TEACHER_APP} from '../../lib/variant';
import {principalTheme, teacherTheme} from '../../lib/theme';
import {AuthBrand} from '../_components/AuthBrand';

/** نسيت كلمة المرور: يرسل رابط اختيار كلمة جديدة إلى بريد الحساب. */
export default function ForgotPassword() {
  const t = IS_PRINCIPAL_APP ? principalTheme : teacherTheme;
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    const typed = email.trim();
    if (isLoginEmail(typed) || loginNumber(toLoginEmail(typed))) {
      setBusy(false); setError('تدخل برقم وليس ببريد؟ اطلب كلمة مرور جديدة من مدير المدرسة.'); return;
    }
    const {error} = await recoveryClient().auth.resetPasswordForEmail(typed, {redirectTo: RESET_URL});
    setBusy(false);
    if (error) setError(authError(error, 'تعذر إرسال الرابط. حاول مرة أخرى.')); else setSent(true);
  }

  return (
    <main style={{maxWidth: 420, margin: '8vh auto', padding: 24, background: 'white', borderRadius: 18, color: t.primary, width: 'calc(100% - 32px)', boxSizing: 'border-box'}}>
      <AuthBrand title="نسيت كلمة المرور"/>
      {sent
        ? <p role="status" style={{lineHeight: 1.9}}>إن كان هذا البريد مسجّلًا فسيصلك رابط لاختيار كلمة مرور جديدة. افتح بريدك، وابحث في الرسائل غير المرغوبة إن لم تجده.</p>
        : <form onSubmit={submit} style={{display: 'grid', gap: 12}}>
            <label>البريد الإلكتروني أو رقم الدخول<input type="text" inputMode="email" required dir="ltr" autoComplete="username" autoCapitalize="none" value={email} onChange={e => setEmail(e.target.value)} style={{width: '100%', boxSizing: 'border-box', padding: 12, marginTop: 6, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16}}/></label>
            {error && <p role="alert" style={{color: '#a12222', margin: 0}}>{error}</p>}
            <button disabled={busy} style={{padding: 14, border: 0, borderRadius: 12, background: t.primary, color: 'white', fontFamily: 'inherit', fontWeight: 700}}>{busy ? 'جارٍ الإرسال...' : 'أرسل الرابط'}</button>
          </form>}
      {!error && <p style={{color: '#4a6072', lineHeight: 1.9}}>تدخل برقم وليس ببريد؟ اطلب كلمة مرور جديدة من مدير المدرسة.</p>}
      {IS_TEACHER_APP && <p style={{color: '#4a6072', lineHeight: 1.9}}>تدخل باختيار اسمك؟ لا تحتاج كلمة مرور، افتح رابط مدرستك.</p>}
      <Link href="/login" style={{display: 'block', marginTop: 16, color: t.primary, fontWeight: 700}}>العودة إلى الدخول</Link>
    </main>
  );
}
