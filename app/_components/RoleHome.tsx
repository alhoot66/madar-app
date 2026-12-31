'use client';
import Link from 'next/link';
import {APP_VERSION} from '../../lib/variant';
import {useRouter} from 'next/navigation';
import {confirmSignOut} from '../../lib/sign-out';
import type {Theme} from '../../lib/theme';
import {useSupport} from '../../lib/support';

type Props = {
  title: string;
  roleLabel: string;
  schoolName?: string | null;
  theme: Theme;
  links: {href: string; label: string; primary?: boolean}[];
  modules: {label: string; href?: string}[];
  /** مربع كبير يجمع عدة صفحات مرتبة (مثل «جدول المعلمين»). */
  groups?: {title: string; icon: string; items: {href: string; label: string}[]}[];
  children?: React.ReactNode;
};

// أيقونة لكل قسم في الصفحة الرئيسية.
const ICONS: Record<string, string> = {
  '/admin': '🏫', '/classes': '👨‍🎓', '/admin/timetable': '🗓️', '/my-timetable': '🗓️', '/principal/cover': '🔄', '/principal/bell': '🔔', '/bell': '🔔',
  '/principal/admin-followup': '📋', '/principal/followup': '⚖️', '/principal/approvals': '✅', '/principal/reports': '🖨️',
  '/requests': '✍️', '/meetings': '👥', '/principal/meetings': '👥', '/account': '👤', '/classroom': '🪑', '/grades': '💯', '/tests': '🖊️', '/principal/exams': '📝', '/my-exams': '📝', '/classes/pick?to=attendance': '📝', '/classes/pick?to=behavior': '⚖️', '/classes/pick?to=report': '🖨️',
  'https://q.tahdiri.com/powerpoint/library': '📽️',
};

/** الهيكل المشترك لواجهتي المعلم والمدير: كل الأقسام مربعات متساوية. */
export function RoleHome({title, roleLabel, schoolName, theme: t, links, modules, groups = [], children}: Props) {
  const router = useRouter();
  const support = useSupport(); // «اتصل بنا» لا يظهر حتى يُضبط رقم الدعم
  async function signOut() {
    if (await confirmSignOut()) router.replace('/login');
  }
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
        {groups.map(g => (
          <section key={g.title} style={{gridColumn: '1 / -1', background: 'white', borderRadius: 18, border: `1.5px solid ${t.accent}`, boxShadow: '0 4px 14px rgba(12,36,33,0.06)', padding: 18}}>
            <h2 style={{margin: '0 0 14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, color: t.primary, fontSize: 21}}>
              <span aria-hidden="true" style={{fontSize: 30}}>{g.icon}</span>{g.title}
            </h2>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10}}>
              {g.items.map((it, i) => (
                <Link key={it.href} href={it.href} style={{display: 'flex', alignItems: 'center', gap: 10, minHeight: 64, padding: '12px 14px', borderRadius: 14, background: t.soft, color: t.primary, textDecoration: 'none', fontWeight: 700}}>
                  <span style={{flex: 'none', width: 28, height: 28, borderRadius: 999, background: t.primary, color: 'white', display: 'grid', placeItems: 'center', fontSize: 14}}>{i + 1}</span>
                  {it.label}
                </Link>
              ))}
            </div>
          </section>
        ))}
        {[...links.map(l => ({href: l.href, label: l.label})), ...modules, ...(support ? [{label: 'اتصل بنا: مشكلة أو اقتراح', href: '/contact'}] : [])].map(m => {
          const [head, ...rest] = m.label.split(':');
          const sub = rest.join(':').trim();
          const inner = <>
            <span aria-hidden="true" style={{fontSize: 34, lineHeight: 1}}>{ICONS[m.href ?? ''] ?? (m.href === '/contact' ? '💬' : '📁')}</span>
            <b style={{fontSize: 17, lineHeight: 1.4}}>{head.trim()}</b>
            {sub && <small style={{color: '#4a6072', lineHeight: 1.5}}>{sub}</small>}
            {!m.href && <small style={{color: '#9fb0c0'}}>قيد التطوير</small>}
          </>;
          const box: React.CSSProperties = {aspectRatio: '1 / 1', minHeight: 160, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, textAlign: 'center', background: 'white', borderRadius: 18, color: t.primary, textDecoration: 'none', border: `1.5px solid ${t.accent}`, boxShadow: '0 4px 14px rgba(12,36,33,0.06)'};
          // موقع خارجي: يُفتح خارج مدار، ولا يُرسل إليه عنوان الصفحة ولا أي بيانات.
          if (m.href?.startsWith('https://')) return <a key={m.label} href={m.href} target="_blank" rel="noopener noreferrer" style={box}>{inner}</a>;
          return m.href
            ? <Link key={m.label} href={m.href} style={box}>{inner}</Link>
            : <div key={m.label} style={{...box, opacity: .55}}>{inner}</div>;
        })}
      </div>
      <button style={{marginTop: 28}} onClick={signOut}>تسجيل الخروج</button>
      {APP_VERSION && <p style={{marginTop: 18, fontSize: 12, opacity: .6}}>الإصدار {APP_VERSION}</p>}
    </main>
  );
}
