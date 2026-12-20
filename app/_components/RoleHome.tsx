'use client';
import Link from 'next/link';
import {APP_VERSION} from '../../lib/variant';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import type {Theme} from '../../lib/theme';

type Props = {
  title: string;
  roleLabel: string;
  schoolName?: string | null;
  theme: Theme;
  links: {href: string; label: string; primary?: boolean}[];
  modules: {label: string; href?: string}[];
  children?: React.ReactNode;
};

/** الهيكل المشترك لواجهتي المعلم والمدير. */
export function RoleHome({title, roleLabel, schoolName, theme: t, links, modules, children}: Props) {
  const router = useRouter();
  return (
    <main style={{maxWidth: 950, margin: 'auto', padding: 30}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '22px 24px'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12}}>
          <h1 style={{margin: 0}}>{title}</h1>
          <span style={{padding: '6px 14px', borderRadius: 999, background: t.accent, color: t.primaryDark, fontWeight: 700}}>{roleLabel}</span>
        </div>
        <p style={{margin: '8px 0 0', fontSize: 18}}>{schoolName || 'مدرستك'}</p>
      </div>
      {children}
      {links.map(l => (
        <Link key={l.href} href={l.href} style={{display: 'block', marginTop: 16, padding: 16, textAlign: 'center', borderRadius: 14, textDecoration: 'none', fontWeight: 700, ...(l.primary ? {background: t.primary, color: 'white'} : {background: 'white', color: t.primary, border: `1.5px solid ${t.primary}`})}}>{l.label}</Link>
      ))}
      {modules.length > 0 && <h2 style={{fontSize: 17, margin: '28px 4px 0', color: t.primary}}>أقسام المتابعة</h2>}
      {modules.length > 0 && <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: 14, marginTop: 12}}>
        {modules.map(m => m.href
          ? <Link key={m.label} href={m.href} style={{display: 'block', padding: 22, background: 'white', borderRadius: 14, color: t.primary, textDecoration: 'none', border: `1.5px solid ${t.accent}`}}><h3 style={{marginTop: 0}}>{m.label}</h3><small style={{fontWeight: 700}}>فتح ←</small></Link>
          : <section key={m.label} style={{padding: 22, background: 'white', borderRadius: 14, color: t.primary}}><h3 style={{marginTop: 0}}>{m.label}</h3><small>قيد التطوير</small></section>)}
      </div>}
      <button style={{marginTop: 28}} onClick={async () => { await supabase().auth.signOut(); router.replace('/login'); }}>تسجيل الخروج</button>
      {APP_VERSION && <p style={{marginTop: 18, fontSize: 12, opacity: .6}}>الإصدار {APP_VERSION}</p>}
    </main>
  );
}
