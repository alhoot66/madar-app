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

// أيقونة لكل قسم في الصفحة الرئيسية.
const ICONS: Record<string, string> = {
  '/admin': '🏫', '/classes': '👨‍🎓', '/admin/timetable': '🗓️', '/principal/cover': '🔄', '/principal/bell': '🔔', '/bell': '🔔',
  '/principal/admin-followup': '📋', '/principal/followup': '⚖️', '/principal/approvals': '✅', '/principal/reports': '🖨️',
  '/requests': '✍️', '/classes/pick?to=attendance': '📝', '/classes/pick?to=behavior': '⚖️', '/classes/pick?to=report': '🖨️',
};

/** الهيكل المشترك لواجهتي المعلم والمدير: كل الأقسام مربعات متساوية. */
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
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(180px,1fr))', gap: 14, marginTop: 20}}>
        {[...links.map(l => ({href: l.href, label: l.label})), ...modules].map(m => {
          const [head, ...rest] = m.label.split(':');
          const sub = rest.join(':').trim();
          const inner = <>
            <span aria-hidden="true" style={{fontSize: 34, lineHeight: 1}}>{ICONS[m.href ?? ''] ?? '📁'}</span>
            <b style={{fontSize: 17, lineHeight: 1.4}}>{head.trim()}</b>
            {sub && <small style={{color: '#4a6072', lineHeight: 1.5}}>{sub}</small>}
            {!m.href && <small style={{color: '#9fb0c0'}}>قيد التطوير</small>}
          </>;
          const box: React.CSSProperties = {aspectRatio: '1 / 1', minHeight: 160, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, textAlign: 'center', background: 'white', borderRadius: 18, color: t.primary, textDecoration: 'none', border: `1.5px solid ${t.accent}`, boxShadow: '0 4px 14px rgba(12,36,33,0.06)'};
          return m.href
            ? <Link key={m.label} href={m.href} style={box}>{inner}</Link>
            : <div key={m.label} style={{...box, opacity: .55}}>{inner}</div>;
        })}
      </div>
      <button style={{marginTop: 28}} onClick={async () => { await supabase().auth.signOut(); router.replace('/login'); }}>تسجيل الخروج</button>
      {APP_VERSION && <p style={{marginTop: 18, fontSize: 12, opacity: .6}}>الإصدار {APP_VERSION}</p>}
    </main>
  );
}
