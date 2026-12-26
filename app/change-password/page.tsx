'use client';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import {authError} from '../../lib/auth-error';
import {APP_TITLE, IS_PRINCIPAL_APP} from '../../lib/variant';
import {principalTheme, teacherTheme} from '../../lib/theme';
import {PasswordField} from '../_components/PasswordField';

/** تغيير كلمة المرور المؤقتة عند أول دخول (أو في أي وقت). */
export default function ChangePassword() {
  const router = useRouter();
  const t = IS_PRINCIPAL_APP ? principalTheme : teacherTheme;
  const [ready, setReady] = useState(false);
  const [forced, setForced] = useState(false);
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const {data: {session}} = await supabase().auth.getSession(); // من الجهاز، فلا يُخرجه ضعف الشبكة
      const user = session?.user;
      if (!user) { router.replace('/login'); return; }
      setForced(Boolean(user.user_metadata?.must_change_password));
      setReady(true);
    })().catch(() => router.replace('/login'));
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (pw.length < 8) { setError('كلمة المرور 8 خانات على الأقل'); return; }
    if (pw !== confirm) { setError('كلمتا المرور غير متطابقتين'); return; }
    setBusy(true);
    const {error} = await supabase().auth.updateUser({password: pw, data: {must_change_password: false}});
    setBusy(false);
    if (error) { setError(/same|different/i.test(error.message) ? 'اختر كلمة مرور مختلفة عن المؤقتة' : authError(error, 'تعذر تغيير كلمة المرور. حاول مرة أخرى.')); return; }
    router.replace('/dashboard');
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const input: React.CSSProperties = {width: '100%', boxSizing: 'border-box', padding: 12, marginTop: 6, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16, direction: 'ltr'};
  return (
    <main style={{maxWidth: 420, margin: '8vh auto', padding: 24, background: 'white', borderRadius: 18}}>
      <h1 style={{marginTop: 0, color: t.primary, fontSize: 24}}>تغيير كلمة المرور</h1>
      <p style={{color: '#4a6072'}}>{forced ? `مرحبًا بك في ${APP_TITLE}. دخلت بكلمة مرور مؤقتة، فاختر كلمة مرور خاصة بك قبل المتابعة.` : 'اختر كلمة مرور جديدة.'}</p>
      <form onSubmit={submit} style={{display: 'grid', gap: 12}}>
        <div>
          <label htmlFor="change-password">كلمة المرور الجديدة</label>
          <PasswordField id="change-password" autoComplete="new-password" required minLength={8} value={pw} onChange={setPw} style={input}/>
        </div>
        <div>
          <label htmlFor="change-password-confirm">تأكيد كلمة المرور</label>
          <PasswordField id="change-password-confirm" autoComplete="new-password" required minLength={8} value={confirm} onChange={setConfirm} style={input}/>
        </div>
        <small style={{color: '#4a6072'}}>8 خانات على الأقل.</small>
        {error && <p role="alert" style={{color: '#a12222', margin: 0}}>{error}</p>}
        <button disabled={busy} style={{padding: 14, border: 0, borderRadius: 12, background: t.primary, color: 'white', fontFamily: 'inherit', fontWeight: 700}}>{busy ? 'جارٍ الحفظ...' : 'حفظ ومتابعة'}</button>
      </form>
      <button type="button" style={{marginTop: 16}} onClick={async () => { await supabase().auth.signOut(); router.replace('/login'); }}>تسجيل الخروج</button>
    </main>
  );
}
