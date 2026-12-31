'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {usePathname, useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import {confirmSignOut} from '../../lib/sign-out';
import {isSchoolManager} from '../../lib/roles';
import {APP_VERSION, IS_TEACHER_APP} from '../../lib/variant';
import {applySchoolType} from '../../lib/designTheme';
import {useSupport} from '../../lib/support';

// «صفحة واحدة» (قرار المستخدم 2026-12-20): القائمة الجانبية ثابتة دائمًا للمدير والوكيل،
// والضغط عليها يغيّر المحتوى في مكانه بدل الانتقال إلى صفحة منفصلة.
const D = {side: 'var(--d-side)', main: 'var(--d-main)', bg: 'var(--d-bg)'};
const AREAS = ['/principal', '/admin', '/classes'];

type Item = {href: string; label: string; match?: string[]; adminOnly?: boolean};

export function AdminFrame({children}: {children: React.ReactNode}) {
  const path = usePathname() ?? '';
  const router = useRouter();
  const [role, setRole] = useState<{manager: boolean; admin: boolean; girls: boolean} | null>(null);
  const inArea = !IS_TEACHER_APP && AREAS.some(a => path === a || path.startsWith(a + '/'));

  useEffect(() => {
    if (!inArea || role) return;
    (async () => {
      const db = supabase();
      const {data: {session}} = await db.auth.getSession();
      if (!session) return;
      let {data, error} = await db.from('profiles').select('role,schools(school_type,solo)').eq('user_id', session.user.id).maybeSingle();
      if (error && /solo/i.test(error.message ?? '')) {
        ({data, error} = await db.from('profiles').select('role,schools(school_type)').eq('user_id', session.user.id).maybeSingle());
      }
      const r = (data as {role?: string; schools?: {school_type?: string | null; solo?: boolean} | null} | null);
      applySchoolType(r?.schools?.school_type);
      const solo = Boolean(r?.schools?.solo);
      setRole({manager: isSchoolManager(r?.role, solo), admin: r?.role === 'admin' && !solo, girls: r?.schools?.school_type === 'girls'});
    })();
  }, [inArea, role]);

  if (!inArea || !role?.manager) return <>{children}</>;
  const g = role.girls;
  const items: Item[] = [
    {href: '/principal', label: 'الرئيسية'},
    {href: '/principal/admin-followup', label: g ? 'المتابعة الإدارية للمعلمات' : 'المتابعة الإدارية للمعلمين'},
    {href: '/principal/period-attendance', label: 'رصد الغياب من الجدول'},
    {href: '/principal/followup', label: 'السلوك والمواظبة'},
    {href: '/principal/approvals', label: 'الاعتماد الإلكتروني'},
    {href: '/classes', label: g ? 'الفصول والطالبات' : 'الفصول والطلاب', match: ['/classes', '/principal/import-students']},
    {href: role.admin ? '/admin/timetable' : '/principal/cover', label: g ? 'جدول المعلمات والانتظار' : 'جدول المعلمين والانتظار', match: ['/admin/timetable', '/principal/cover', '/admin/assignments', '/admin/teachers']},
    {href: '/principal/exams', label: 'الاختبارات'},
    {href: '/principal/grades', label: 'الدرجات والكشوف'},
    {href: '/principal/reports', label: 'التقارير'},
    {href: '/principal/bell', label: 'الجرس المدرسي'},
    {href: '/admin', label: 'بيانات المدرسة', match: ['/admin/school', '/admin/backup'], adminOnly: true},
    {href: '/principal/signature', label: 'التوقيع والختم', adminOnly: true},
    {href: '/principal/share', label: 'مشاركة النظام', adminOnly: true},
  ];
  const isActive = (it: Item) => it.href === '/principal' ? path === '/principal' || path === '/principal/'
    : [it.href, ...(it.match ?? [])].some(m => path === m || path.startsWith(m + '/') || (m === '/admin' && path === '/admin/'));

  return (
    <div className="admin-frame" style={{display: 'flex', minHeight: '100vh', background: D.bg, color: '#1e293b'}}>
      <style>{`@media (max-width: 760px) { .admin-frame { flex-direction: column; } .admin-frame > aside { width: auto !important; position: static !important; height: auto !important; } }
/* ارتفاع الشاشة الكامل والخلفية الرمادية كانا يضيفان ورقة ثانية فارغة عند الطباعة من سفاري. */
@media print { .admin-frame > aside { display: none !important; } .admin-frame { display: block !important; min-height: 0 !important; background: white !important; } body { background: white !important; } }`}</style>
      <aside style={{width: 250, flex: 'none', background: D.side, color: 'white', padding: 20, display: 'flex', flexDirection: 'column', boxSizing: 'border-box', position: 'sticky', top: 0, height: '100vh', overflowY: 'auto'}}>
        <h2 style={{fontSize: 20, margin: '0 0 24px', textAlign: 'center', color: '#38bdf8'}}>نظام مدار</h2>
        {items.filter(i => !i.adminOnly || role.admin).map(i => <SideLink key={i.href} href={i.href} label={i.label} active={isActive(i)}/>)}
        <ContactItem active={path.startsWith('/principal/contact')}/>
        <button type="button" onClick={async () => { if (!await confirmSignOut()) return; setRole(null); router.replace('/login'); }}
          style={{marginTop: 'auto', background: '#be123c', color: 'white', border: 0, padding: '12px 15px', borderRadius: 8, fontFamily: 'inherit', fontSize: 15, cursor: 'pointer'}}>تسجيل الخروج</button>
        {APP_VERSION && <small style={{textAlign: 'center', opacity: .6, marginTop: 10}}>الإصدار {APP_VERSION}</small>}
      </aside>
      <div style={{flex: 1, minWidth: 0}}>{children}</div>
    </div>
  );
}

/** لا يظهر حتى يُضبط رقم الدعم. */
function ContactItem({active}: {active: boolean}) {
  return useSupport() ? <SideLink href="/principal/contact" label="اتصل بنا والاقتراحات" active={active}/> : null;
}

function SideLink({href, label, active}: {href: string; label: string; active: boolean}) {
  const [hover, setHover] = useState(false);
  return (
    <Link href={href} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{color: active || hover ? 'white' : '#e2e8f0', background: active || hover ? D.main : 'transparent', textDecoration: 'none', padding: '11px 15px', borderRadius: 8, marginBottom: 6, display: 'block'}}>
      {label}
    </Link>
  );
}
