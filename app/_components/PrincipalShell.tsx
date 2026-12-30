'use client';
import {useEffect} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useSchool, type SchoolProfile} from '../../lib/useSchool';
import {isSchoolManager} from '../../lib/roles';
import type {Theme} from '../../lib/theme';
import {PrincipalName} from './PrincipalName';
import {SignedLine} from './SignSheet';
import type {SheetSignature} from '../../lib/signature';

// تنسيق الطباعة المشترك: يخفي الأزرار والفلاتر ويطبع الجداول بالأبيض والأسود.
export const PRINT_CSS = `
@media print {
  .no-print { display: none !important; }
  body { background: white !important; }
  body, h1, h2, h3, table, th, td, b, span, small { color: black !important; }
  main { max-width: none !important; padding: 0 !important; }
  .print-only { display: block !important; }
  section, .card { box-shadow: none !important; break-inside: avoid; }
  table { font-size: 12px; }
  th, td { border: 1px solid #999 !important; }
  .page-break { break-before: page; }
}
.print-only { display: none; }
`;

type Ctx = {profile: SchoolProfile; theme: Theme; girls: boolean};

/** هيكل صفحات المدير والوكيل: تحقق من الدور + رأس أخضر + رجوع إلى اللوحة. */
export function PrincipalShell({title, children}: {title: string; children: (ctx: Ctx) => React.ReactNode}) {
  const router = useRouter();
  const {ready, profile, theme: t} = useSchool();
  const manager = isSchoolManager(profile?.role, profile?.schools?.solo);
  useEffect(() => { if (ready && !manager) router.replace('/teacher'); }, [ready, manager, router]);
  if (!ready || !manager || !profile) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const girls = profile.schools?.school_type === 'girls';
  return (
    <main style={{maxWidth: 1100, margin: 'auto', padding: 20}}>
      <style>{PRINT_CSS}</style>
      <div className="no-print" style={{background: 'white', color: 'var(--d-side)', borderRadius: 12, padding: '15px 22px', borderBottom: '1px solid #e2e8f0', boxShadow: '0 2px 10px rgba(0,0,0,0.06)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap'}}>
        <div><h1 style={{margin: 0, fontSize: 22}}>{title}</h1><p style={{margin: '4px 0 0', color: '#64748b'}}>{profile.schools?.name}</p></div>
        <Link href="/principal" style={{color: 'white', background: 'var(--d-main)', padding: '8px 16px', borderRadius: 6, textDecoration: 'none', fontSize: 14, fontWeight: 700}}>العودة للرئيسية</Link>
      </div>
      {children({profile, theme: t, girls})}
    </main>
  );
}

/** رأس الصفحة المطبوعة: اسم المدرسة والعنوان والتاريخ. */
export function PrintHeader({school, title, subtitle}: {school?: string | null; title: string; subtitle?: string}) {
  return (
    <div className="print-only" style={{textAlign: 'center', marginBottom: 12, color: 'black'}}>
      <div style={{fontSize: 13}}>المملكة العربية السعودية — وزارة التعليم</div>
      <h2 style={{margin: '6px 0'}}>{school ?? ''}</h2>
      <h3 style={{margin: '4px 0'}}>{title}</h3>
      {subtitle && <div style={{fontSize: 13}}>{subtitle}</div>}
      <div style={{fontSize: 12, marginTop: 4}}>تاريخ الطباعة: {new Date().toLocaleDateString('ar-SA')}</div>
    </div>
  );
}

/** خانات التوقيع أسفل التقرير المطبوع. sig توقيع المدير إن اعتمد هذه الورقة بنفسه. */
export function Signatures({girls, who = ['teacher', 'deputy', 'admin'], teacherName, sig}: {girls: boolean; who?: ('teacher' | 'deputy' | 'admin')[]; teacherName?: string; sig?: SheetSignature | null}) {
  const label = {teacher: girls ? 'المعلمة' : 'المعلم', deputy: girls ? 'الوكيلة' : 'الوكيل', admin: girls ? 'المديرة' : 'المدير'};
  return (
    <div className="print-only" style={{marginTop: 40, color: 'black'}}>
      <div style={{display: 'flex', justifyContent: 'space-around', gap: 20}}>
        {who.map(w => <div key={w} style={{textAlign: 'center', minWidth: 160}}><b>{label[w]}</b><div style={{marginTop: 10}}>الاسم: {w === 'admin' ? <PrincipalName fallback=".........................."/> : (w === 'teacher' && teacherName) || '..........................'}</div>{w === 'admin' && sig ? <SignedLine sig={sig}/> : <div style={{marginTop: 10}}>التوقيع: ........................</div>}</div>)}
      </div>
    </div>
  );
}

export const tableStyle: React.CSSProperties = {width: '100%', borderCollapse: 'collapse', fontSize: 14, background: 'white'};
export const cellStyle: React.CSSProperties = {padding: '7px 9px', borderBottom: '1px solid #e3e9ef', textAlign: 'start', verticalAlign: 'top'};
export const cardStyle: React.CSSProperties = {background: 'white', borderRadius: 16, padding: 16, marginTop: 16, boxShadow: '0 4px 14px rgba(31,107,69,0.07)'};
export const btnStyle = (t: Theme, solid = false): React.CSSProperties => ({minHeight: 40, padding: '0 14px', borderRadius: 10, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer', border: `1.5px solid ${t.primary}`, background: solid ? t.primary : 'white', color: solid ? 'white' : t.primary});
export const inputStyle: React.CSSProperties = {padding: 9, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 15, background: 'white'};
