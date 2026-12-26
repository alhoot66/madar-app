'use client';
import {useEffect, useRef, useState} from 'react';
import Link from 'next/link';
import type {SupabaseClient} from '@supabase/supabase-js';
import {authError} from '../../lib/auth-error';
import {recoveryClient} from '../../lib/recovery';
import {teacherTheme as t} from '../../lib/theme';
import {AuthBrand} from '../_components/AuthBrand';
import {PasswordField} from '../_components/PasswordField';

/** يفتحها رابط البريد: اختيار كلمة مرور جديدة، ثم الدخول بها من برنامج المستخدم. */
export default function ResetPassword() {
  const db = useRef<SupabaseClient | null>(null);
  const [state, setState] = useState<'loading' | 'invalid' | 'form' | 'done'>('loading');
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (db.current) return;
    const h = new URLSearchParams(window.location.hash.slice(1));
    const access_token = h.get('access_token'), refresh_token = h.get('refresh_token');
    if (!access_token || !refresh_token || h.get('type') !== 'recovery') { setState('invalid'); return; }
    window.history.replaceState(null, '', window.location.pathname); // لا يبقى الرمز في سجل المتصفح
    const c = db.current = recoveryClient();
    c.auth.setSession({access_token, refresh_token}).then(({error}) => setState(error ? 'invalid' : 'form')).catch(() => setState('invalid'));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (pw !== confirm) { setError('كلمتا المرور غير متطابقتين'); return; }
    setBusy(true);
    const {error} = await db.current!.auth.updateUser({password: pw, data: {must_change_password: false}});
    setBusy(false);
    if (error) setError(authError(error, 'تعذر الحفظ. حاول مرة أخرى.')); else setState('done');
  }

  const input: React.CSSProperties = {width: '100%', boxSizing: 'border-box', padding: 12, marginTop: 6, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16, direction: 'ltr'};
  return (
    <main style={{maxWidth: 420, margin: '8vh auto', padding: 24, background: 'white', borderRadius: 18, color: t.primary, width: 'calc(100% - 32px)', boxSizing: 'border-box'}}>
      <AuthBrand title="كلمة مرور جديدة"/>
      {state === 'loading' && <p>جارٍ التحميل...</p>}
      {state === 'invalid' && <><p role="alert">الرابط غير صالح أو انتهت مدته.</p><Link href="/forgot-password" style={{color: t.primary, fontWeight: 700}}>اطلب رابطًا جديدًا</Link></>}
      {state === 'done' && <p role="status" style={{lineHeight: 1.9}}>تم حفظ كلمة المرور. ارجع إلى برنامج مدار الذي تستخدمه، وادخل ببريدك وكلمة المرور الجديدة.</p>}
      {state === 'form' && (
        <form onSubmit={submit} style={{display: 'grid', gap: 12}}>
          <div>
            <label htmlFor="new-password">كلمة المرور الجديدة</label>
            <PasswordField id="new-password" autoComplete="new-password" required minLength={8} value={pw} onChange={setPw} style={input}/>
          </div>
          <div>
            <label htmlFor="confirm-password">تأكيد كلمة المرور</label>
            <PasswordField id="confirm-password" autoComplete="new-password" required minLength={8} value={confirm} onChange={setConfirm} style={input}/>
          </div>
          <small style={{color: '#4a6072'}}>8 خانات على الأقل.</small>
          {error && <p role="alert" style={{color: '#a12222', margin: 0}}>{error}</p>}
          <button disabled={busy} style={{padding: 14, border: 0, borderRadius: 12, background: t.primary, color: 'white', fontFamily: 'inherit', fontWeight: 700}}>{busy ? 'جارٍ الحفظ...' : 'حفظ'}</button>
        </form>
      )}
    </main>
  );
}
