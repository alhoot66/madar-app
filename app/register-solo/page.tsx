'use client';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {authError} from '../../lib/auth-error';
import {SOLO_SIGNUP_CLOSED, SOLO_SIGNUP_OPEN} from '../../lib/school-signup';
import {teacherTheme as t} from '../../lib/theme';
import {AuthBrand} from '../_components/AuthBrand';
import {PasswordField} from '../_components/PasswordField';

/** معلم بلا مدرسة (ملف 061): حساب مستقل يضيف فيه فصوله وطلابه بنفسه، ولا يحتاج موافقة أحد. */
export default function RegisterSolo() {
  return SOLO_SIGNUP_OPEN ? <SoloForm/> : <SignupClosed/>;
}

function SignupClosed() {
  return (
    <main style={{maxWidth: 460, margin: '6vh auto', padding: 28, background: 'white', borderRadius: 18, textAlign: 'center', width: 'calc(100% - 32px)', boxSizing: 'border-box'}}>
      <AuthBrand title={SOLO_SIGNUP_CLOSED}/>
      <p style={{lineHeight: 2}}>مدرستك في مدار؟ <Link href="/register-staff" style={{color: t.primary, fontWeight: 700}}>سجّل باسم مدرستك</Link><br/>لديك حساب؟ <Link href="/login" style={{color: t.primary, fontWeight: 700}}>تسجيل الدخول</Link></p>
    </main>
  );
}

function SoloForm() {
  const router = useRouter();
  const [signedInAs, setSignedInAs] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<'boys' | 'girls'>('boys');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // من له حساب بلا مدرسة (سجّل ولم يكمل) لا يكتب بريده مرة أخرى.
  useEffect(() => { supabase().auth.getSession().then(({data}) => setSignedInAs(data.session?.user.email || null)).catch(() => {}); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const db = supabase();
      if (!signedInAs) {
        const {data, error} = await db.auth.signUp({email: email.trim(), password});
        if (error) throw error;
        if (!data.session) throw new Error('هذا البريد مسجّل من قبل. ادخل به من صفحة الدخول.');
        setSignedInAs(data.user?.email ?? email.trim());
      }
      const {error} = await db.rpc('register_solo', {p_full_name: name, p_type: type});
      if (error) {
        if (/register_solo|schema cache|does not exist/i.test(error.message ?? '')) {
          throw new Error('تسجيل المعلم بدون مدرسة غير مفعّل بعد. حاول لاحقًا أو سجّل باسم مدرستك.');
        }
        throw error;
      }
      router.replace('/dashboard');
    } catch (err) { setError(authError(err, 'تعذر التسجيل. حاول مرة أخرى.')); setBusy(false); }
  }
  async function signOut() { await supabase().auth.signOut(); setSignedInAs(null); }

  const input: React.CSSProperties = {width: '100%', boxSizing: 'border-box', padding: 12, marginTop: 6, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16};
  const label: React.CSSProperties = {fontWeight: 700, fontSize: 15};
  return (
    <main style={{maxWidth: 460, margin: '6vh auto', padding: 28, background: 'white', borderRadius: 18, width: 'calc(100% - 32px)', boxSizing: 'border-box'}}>
      <AuthBrand title="تسجيل معلم بدون مدرسة" subtitle="تدخل مباشرة، وتضيف فصولك وطلابك بنفسك، ولا يراها غيرك. تجد فصلًا تجريبيًا جاهزًا بأسماء غير حقيقية لتجرب عليه."/>
      <form onSubmit={submit} style={{display: 'grid', gap: 14}}>
        <fieldset style={{border: 0, padding: 0, margin: 0}}>
          <legend style={label}>طلابك</legend>
          <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 8}}>
            {(['boys', 'girls'] as const).map(v => (
              <label key={v} style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: 12, border: `2px solid ${type === v ? t.primary : '#d5dee7'}`, background: type === v ? t.soft : 'white', color: t.primary, fontWeight: 700, cursor: 'pointer'}}>
                <input type="radio" name="type" value={v} checked={type === v} onChange={() => setType(v)}/>{v === 'boys' ? 'بنين' : 'بنات'}
              </label>
            ))}
          </div>
        </fieldset>
        <label style={label}>اسمك<input required minLength={3} maxLength={120} value={name} onChange={e => setName(e.target.value)} style={input}/></label>
        {signedInAs
          ? <p style={{margin: 0, padding: '10px 14px', borderRadius: 12, background: t.soft, fontSize: 14}}>البريد: <b dir="ltr" style={{display: 'inline-block'}}>{signedInAs}</b>. <button type="button" onClick={signOut} style={{background: 'none', border: 0, padding: 0, color: t.primary, fontFamily: 'inherit', fontSize: 14, fontWeight: 700, textDecoration: 'underline', cursor: 'pointer'}}>استخدم بريدًا آخر</button></p>
          : <>
              <label style={label}>البريد الإلكتروني<input required type="email" value={email} onChange={e => setEmail(e.target.value)} style={{...input, direction: 'ltr', textAlign: 'right'}}/></label>
              <div>
                <label htmlFor="solo-password" style={label}>كلمة المرور</label>
                <PasswordField id="solo-password" required autoComplete="new-password" minLength={8} value={password} onChange={setPassword} style={input}/>
              </div>
            </>}
        <button disabled={busy} style={{padding: 14, border: 0, borderRadius: 12, background: t.primary, color: 'white', fontFamily: 'inherit', fontSize: 16, fontWeight: 700}}>{busy ? 'جارٍ التسجيل' : 'ابدأ الآن'}</button>
        {error && <p role="alert" style={{color: '#a12222', margin: 0}}>{error}</p>}
      </form>
      <p style={{textAlign: 'center', lineHeight: 2}}>مدرستك في مدار؟ <Link href="/register-staff">سجّل باسم مدرستك</Link><br/>لديك حساب؟ <Link href="/login">تسجيل الدخول</Link></p>
    </main>
  );
}
