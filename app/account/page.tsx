'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';
import {appHome} from '../../lib/roles';
import {HomeLink} from '../_components/HomeLink';

// الحساب: حذف الحساب والبيانات من داخل التطبيق.
export default function Account() {
  const {ready, profile, theme: t} = useSchool();
  const router = useRouter();
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const solo = Boolean(profile?.schools?.solo);
  const isAdmin = profile?.role === 'admin' && !solo;
  const schoolName = profile?.schools?.name ?? '';
  const expected = isAdmin ? schoolName : 'حذف';

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    if (confirmText.trim() !== expected) return;
    setBusy(true); setError('');
    const {error} = await supabase().rpc('delete_my_account');
    if (error) { setBusy(false); setError('تعذر حذف الحساب. حاول مرة أخرى.'); return; }
    await supabase().auth.signOut();
    router.replace('/login');
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  return (
    <main style={{maxWidth: 560, margin: 'auto', padding: 20}}>
      <HomeLink role={profile?.role} theme={t}/>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}><h1 style={{margin: 0}}>الحساب</h1></div>
      <section style={{marginTop: 18, background: 'white', borderRadius: 16, padding: 20, border: '1.5px solid #e6b8b8'}}>
        <h2 style={{marginTop: 0, color: '#a12222'}}>حذف الحساب</h2>
        {isAdmin
          ? <p>أنت مدير المدرسة. حذف حسابك <b>يحذف المدرسة كاملة</b>: الفصول والطلاب والغياب والسلوك والدرجات، وحسابات جميع المعلمين والوكلاء. لا يمكن التراجع.</p>
          : solo ? <p>سيُحذف حسابك <b>مع كل فصولك وطلابك وسجلاتهم</b>. لا يمكن التراجع.</p>
          : <p>سيُحذف حسابك نهائيًا. تبقى سجلات المدرسة التي أدخلتَها (غياب، سلوك، درجات) منسوبة إلى مدير المدرسة.</p>}
        <form onSubmit={remove} style={{display: 'grid', gap: 10}}>
          <label htmlFor="c">للتأكيد اكتب: <b>{expected}</b></label>
          <input id="c" value={confirmText} onChange={e => setConfirmText(e.target.value)} style={{padding: 12, borderRadius: 12, border: '1.5px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16}}/>
          <button disabled={busy || confirmText.trim() !== expected} style={{height: 50, border: 0, borderRadius: 14, background: confirmText.trim() === expected ? '#a12222' : '#c9a3a3', color: 'white', fontFamily: 'inherit', fontSize: 16, fontWeight: 700}}>{busy ? 'جارٍ الحذف' : 'حذف حسابي نهائيًا'}</button>
          {error && <p role="alert" style={{margin: 0, color: '#a12222'}}>{error}</p>}
        </form>
      </section>
      <Link href={appHome(profile?.role, profile?.schools?.solo)} style={{display: 'block', marginTop: 20, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى اللوحة</Link>
    </main>
  );
}
