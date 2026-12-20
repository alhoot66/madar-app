'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import {APP_VERSION} from '../../lib/variant';
import type {Theme} from '../../lib/theme';

type Props = {theme: Theme; schoolId: string; schoolName?: string | null; girls: boolean; deputy: boolean; children?: React.ReactNode};

/**
 * الصفحة الرئيسية للإدارة المدرسية كما رسمها المستخدم: صفحة واحدة.
 * ترويسة (شعار الوزارة، الشعار وإدارة التعليم، رؤية)، ثم اسم المدرسة مع بنين/بنات،
 * ثم ثلاثة أعمدة: المعلمون، الطلاب، المدرسة.
 */
export function PrincipalOnePage({theme: t, schoolId, schoolName, girls, deputy, children}: Props) {
  const router = useRouter();
  const [office, setOffice] = useState('');
  const [type, setType] = useState<'boys' | 'girls'>(girls ? 'girls' : 'boys');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    supabase().from('schools').select('edu_office').eq('id', schoolId).maybeSingle()
      .then(({data}) => setOffice((data as {edu_office?: string | null} | null)?.edu_office ?? ''));
  }, [schoolId]);

  async function save(next: {office?: string; type?: 'boys' | 'girls'}) {
    setMsg('');
    const {error} = await supabase().rpc('set_school_header', {p_edu_office: next.office ?? null, p_school_type: next.type ?? null});
    if (error) { setMsg(/function|schema/i.test(error.message) ? 'شغّل ملف madar-principal-all.sql في Supabase أولًا' : error.message); return false; }
    return true;
  }

  async function pickType(v: 'boys' | 'girls') {
    if (deputy || v === type) return;
    if (await save({type: v})) { setType(v); window.location.reload(); }
  }

  async function editOffice() {
    if (deputy) return;
    const v = window.prompt('إدارة التعليم بـ ...', office);
    if (v == null || !v.trim()) return;
    if (await save({office: v.trim()})) setOffice(v.trim());
  }

  const g = type === 'girls';
  const columns: {title: string; items: {href: string; label: string}[]}[] = [
    {title: g ? 'المعلمات' : 'المعلمون', items: [
      deputy ? {href: '/principal/cover', label: 'حصص الانتظار'} : {href: '/admin/timetable', label: g ? 'جدول المعلمات' : 'جدول المعلمين'},
      {href: '/principal/admin-followup', label: 'المتابعة الإدارية'},
      {href: '/principal/approvals', label: 'الاعتماد والتوقيع'},
    ]},
    {title: g ? 'الطالبات' : 'الطلاب', items: [
      {href: '/classes', label: 'الفصول'},
      {href: '/principal/followup?view=attendance', label: 'الغياب'},
      {href: '/principal/followup', label: 'السلوك'},
    ]},
    {title: 'المدرسة', items: [
      {href: '/admin', label: 'بيانات المدرسة'},
      {href: '/principal/reports', label: 'التقارير'},
      {href: '/principal/bell', label: 'الجرس المدرسي'},
    ]},
  ];

  const line: React.CSSProperties = {border: 0, borderTop: `2px solid ${t.accent}`, margin: '14px 0'};
  const logoBox: React.CSSProperties = {width: 160, minHeight: 80, display: 'grid', placeItems: 'center', textAlign: 'center', color: t.primary, fontWeight: 700, fontSize: 14};
  const typeBtn = (v: 'boys' | 'girls', label: string) => (
    <button type="button" onClick={() => pickType(v)} disabled={deputy}
      style={{minWidth: 84, minHeight: 44, borderRadius: 12, border: `1.5px solid ${t.primary}`, background: type === v ? t.primary : 'white', color: type === v ? 'white' : t.primary, fontFamily: 'inherit', fontWeight: 700, fontSize: 16, cursor: deputy ? 'default' : 'pointer'}}>{label}</button>
  );

  return (
    <main style={{maxWidth: 1000, margin: 'auto', padding: '24px 24px 30px'}}>
      <header style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12}}>
        <div style={logoBox}>
          <Logo src="/brand/moe.png" alt="شعار الوزارة"/>
        </div>
        <div style={{textAlign: 'center', color: t.primary, lineHeight: 1.6}}>
          <div style={{fontWeight: 700}}>المملكة العربية السعودية</div>
          <div style={{fontWeight: 700}}>وزارة التعليم</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-school-admin.png" alt="مدار" style={{height: 70, margin: '4px auto', display: 'block'}}/>
          <button type="button" onClick={editOffice} disabled={deputy} title={deputy ? undefined : 'اضغط للتعديل'}
            style={{background: 'none', border: 0, padding: 0, color: t.primary, fontFamily: 'inherit', fontSize: 15, cursor: deputy ? 'default' : 'pointer'}}>
            {office ? `إدارة التعليم بـ${office}` : deputy ? 'إدارة التعليم' : 'إدارة التعليم بـ (اضغط لكتابة اسم المنطقة)'}
          </button>
        </div>
        <div style={logoBox}>
          <Logo src="/brand/vision2030.png" alt="رؤية 2030"/>
        </div>
      </header>

      <hr style={line}/>
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap'}}>
        <h1 style={{margin: 0, fontSize: 22, color: t.primary}}>{schoolName || 'المدرسة'}</h1>
        <div style={{display: 'flex', gap: 8}}>{typeBtn('boys', 'بنين')}{typeBtn('girls', 'بنات')}</div>
      </div>
      {msg && <p role="alert" style={{color: '#b3261e', margin: '8px 0 0'}}>{msg}</p>}
      <hr style={line}/>

      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: 22}}>
        {columns.map(c => (
          <section key={c.title}>
            <h2 style={{margin: '0 0 12px', textAlign: 'center', fontSize: 20, color: t.primary}}>{c.title}</h2>
            <div style={{display: 'flex', flexDirection: 'column', gap: 12}}>
              {c.items.map(it => (
                <Link key={it.href} href={it.href}
                  style={{display: 'grid', placeItems: 'center', minHeight: 72, padding: '12px 14px', borderRadius: 16, background: 'white', border: `1.5px solid ${t.primary}`, boxShadow: '0 4px 14px rgba(12,36,33,0.06)', color: t.primary, textDecoration: 'none', fontWeight: 700, fontSize: 18, textAlign: 'center'}}>
                  {it.label}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>

      {children}

      <hr style={{...line, marginTop: 26}}/>
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
        <button type="button" onClick={async () => { await supabase().auth.signOut(); router.replace('/login'); }}>تسجيل الخروج</button>
        {APP_VERSION && <small style={{opacity: .6}}>الإصدار {APP_VERSION}</small>}
      </div>
    </main>
  );
}

/** شعار اختياري: إذا لم يوجد الملف يظهر اسمه نصًا. */
function Logo({src, alt}: {src: string; alt: string}) {
  const [ok, setOk] = useState(false);
  useEffect(() => { const i = new Image(); i.onload = () => setOk(true); i.src = src; }, [src]);
  // eslint-disable-next-line @next/next/no-img-element
  return ok ? <img src={src} alt={alt} style={{maxWidth: 160, maxHeight: 100, borderRadius: 12}}/> : <span>{alt}</span>;
}
