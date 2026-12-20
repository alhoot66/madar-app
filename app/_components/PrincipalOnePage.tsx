'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import {APP_VERSION} from '../../lib/variant';
import type {Theme} from '../../lib/theme';
import {todayLocal} from '../../lib/dates';

// ألوان تصميم المستخدم للوحة التحكم (2026-12-20).
const D = {side: '#0b2c3d', main: '#0e7490', bg: '#f1f5f9', shadow: '0 2px 8px rgba(0,0,0,0.05)'};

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
  const [stats, setStats] = useState({teachers: '—', attendance: '—', approvals: '—', behavior: '—'});

  // أرقام اليوم للبطاقات. أي جدول غير موجود بعد يظهر «—».
  useEffect(() => {
    const db = supabase();
    const today = todayLocal();
    const n = (r: {count: number | null; error: unknown}) => (r.error || r.count == null ? null : r.count);
    (async () => {
      const [tch, abs, att, pres, appr, viol, beh] = await Promise.all([
        db.from('profiles').select('user_id', {count: 'exact', head: true}).eq('school_id', schoolId).eq('role', 'teacher').eq('active', true),
        db.from('teacher_absences').select('id', {count: 'exact', head: true}).eq('day', today),
        db.from('attendance').select('id', {count: 'exact', head: true}).eq('day', today),
        db.from('attendance').select('id', {count: 'exact', head: true}).eq('day', today).in('status', ['present', 'late']),
        db.from('approval_requests').select('id', {count: 'exact', head: true}).eq('status', 'pending'),
        db.from('student_violations').select('id', {count: 'exact', head: true}).eq('day', today),
        db.from('behavior').select('id', {count: 'exact', head: true}).gte('created_at', `${today}T00:00:00`),
      ]);
      const t = n(tch), a = n(abs), all = n(att), p = n(pres), ap = n(appr), v = n(viol), b = n(beh);
      setStats({
        teachers: t == null ? '—' : String(Math.max(0, t - (a ?? 0))),
        attendance: all ? `${Math.round(((p ?? 0) / all) * 100)}%` : 'لم يُرصد',
        approvals: ap == null ? '—' : String(ap),
        behavior: v == null && b == null ? '—' : String((v ?? 0) + (b ?? 0)),
      });
    })();
  }, [schoolId]);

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
      style={{minWidth: 84, minHeight: 44, borderRadius: 12, border: `1.5px solid ${D.main}`, background: type === v ? D.main : 'white', color: type === v ? 'white' : D.main, fontFamily: 'inherit', fontWeight: 700, fontSize: 16, cursor: deputy ? 'default' : 'pointer'}}>{label}</button>
  );

  const signOut = async () => { await supabase().auth.signOut(); router.replace('/login'); };
  const nav = [
    {href: '/principal', label: 'الرئيسية', active: true},
    {href: '/principal/admin-followup', label: g ? 'المتابعة الإدارية للمعلمات' : 'المتابعة الإدارية للمعلمين'},
    {href: '/principal/followup', label: 'السلوك والمواظبة'},
    {href: '/principal/approvals', label: 'الاعتماد الإلكتروني'},
    ...(deputy ? [] : [{href: '/principal/share', label: 'مشاركة النظام'}]),
  ];
  const cards = [
    {label: g ? 'المعلمات المباشرات اليوم' : 'المعلمون المباشرون اليوم', value: stats.teachers, href: '/principal/admin-followup'},
    {label: g ? 'نسبة حضور الطالبات' : 'نسبة حضور الطلاب', value: stats.attendance, href: '/principal/followup?view=attendance'},
    {label: 'طلبات الاعتماد المعلقة', value: stats.approvals, href: '/principal/approvals'},
    {label: 'ملاحظات السلوك اليومية', value: stats.behavior, href: '/principal/followup'},
  ];

  return (
    <div className="dash" style={{display: 'flex', minHeight: '100vh', background: D.bg, color: '#1e293b', fontFamily: "'Segoe UI', Tahoma, sans-serif"}}>
      <style>{`@media (max-width: 760px) { .dash { flex-direction: column; } .dash > aside { width: auto !important; } }`}</style>
      <aside style={{width: 250, flex: 'none', background: D.side, color: 'white', padding: 20, display: 'flex', flexDirection: 'column', boxSizing: 'border-box'}}>
        <h2 style={{fontSize: 20, margin: '0 0 30px', textAlign: 'center', color: '#38bdf8'}}>نظام مدار</h2>
        {nav.map(n => <SideLink key={n.href} href={n.href} label={n.label} active={!!n.active}/>)}
        <button type="button" onClick={signOut} style={{marginTop: 'auto', background: '#be123c', color: 'white', border: 0, padding: '12px 15px', borderRadius: 8, fontFamily: 'inherit', fontSize: 15, cursor: 'pointer'}}>تسجيل الخروج</button>
        {APP_VERSION && <small style={{textAlign: 'center', opacity: .6, marginTop: 10}}>الإصدار {APP_VERSION}</small>}
      </aside>

      <main style={{flex: 1, padding: 25, minWidth: 0}}>
        <header style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, background: 'white', padding: '12px 22px', borderRadius: 12, marginBottom: 18, boxShadow: D.shadow}}>
          <div style={logoBox}><Logo src="/brand/moe.png" alt="شعار الوزارة"/></div>
          <div style={{textAlign: 'center', color: D.side, lineHeight: 1.6}}>
            <div style={{fontWeight: 700}}>المملكة العربية السعودية</div>
            <div style={{fontWeight: 700}}>وزارة التعليم</div>
            <button type="button" onClick={editOffice} disabled={deputy} title={deputy ? undefined : 'اضغط للتعديل'}
              style={{background: 'none', border: 0, padding: 0, color: D.main, fontFamily: 'inherit', fontSize: 14, cursor: deputy ? 'default' : 'pointer'}}>
              {office ? `إدارة التعليم بـ${office}` : deputy ? 'إدارة التعليم' : 'إدارة التعليم بـ (اضغط لكتابة اسم المنطقة)'}
            </button>
          </div>
          <div style={logoBox}><Logo src="/brand/vision2030.png" alt="رؤية 2030"/></div>
        </header>

        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', background: 'white', padding: '15px 25px', borderRadius: 12, marginBottom: 25, boxShadow: D.shadow}}>
          <h1 style={{margin: 0, fontSize: 22}}>مرحباً بك في بوابة الإدارة المدرسية</h1>
          <div style={{display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap'}}>
            <span style={{fontWeight: 700}}>{schoolName || 'المدرسة'}</span>
            {typeBtn('boys', 'بنين')}{typeBtn('girls', 'بنات')}
          </div>
        </div>
        {msg && <p role="alert" style={{color: '#b3261e', margin: '-12px 0 16px'}}>{msg}</p>}

        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 20}}>
          {cards.map(c => (
            <Link key={c.label} href={c.href} style={{background: 'white', padding: 20, borderRadius: 12, boxShadow: D.shadow, borderRight: `4px solid ${D.main}`, textDecoration: 'none'}}>
              <h3 style={{fontSize: 14, color: '#64748b', margin: '0 0 8px'}}>{c.label}</h3>
              <div style={{fontSize: 28, fontWeight: 700, color: D.side}}>{c.value}</div>
            </Link>
          ))}
        </div>

        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 20, marginTop: 28}}>
          {columns.map(c => (
            <section key={c.title} style={{background: 'white', borderRadius: 12, padding: 16, boxShadow: D.shadow}}>
              <h2 style={{margin: '0 0 12px', fontSize: 17, color: D.side}}>{c.title}</h2>
              <div style={{display: 'grid', gap: 8}}>
                {c.items.map(it => (
                  <Link key={it.href} href={it.href} style={{display: 'block', padding: '11px 14px', borderRadius: 8, background: '#f1f5f9', color: D.side, textDecoration: 'none', fontWeight: 700}}>{it.label}</Link>
                ))}
              </div>
            </section>
          ))}
        </div>

        {children}
      </main>
    </div>
  );
}

function SideLink({href, label, active}: {href: string; label: string; active: boolean}) {
  const [hover, setHover] = useState(false);
  return (
    <Link href={href} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{color: active || hover ? 'white' : '#e2e8f0', background: active || hover ? D.main : 'transparent', textDecoration: 'none', padding: '12px 15px', borderRadius: 8, marginBottom: 8, display: 'block'}}>
      {label}
    </Link>
  );
}

/** شعار اختياري: إذا لم يوجد الملف يظهر اسمه نصًا. */
function Logo({src, alt}: {src: string; alt: string}) {
  const [ok, setOk] = useState(false);
  useEffect(() => { const i = new Image(); i.onload = () => setOk(true); i.src = src; }, [src]);
  // eslint-disable-next-line @next/next/no-img-element
  return ok ? <img src={src} alt={alt} style={{maxWidth: 160, maxHeight: 100, borderRadius: 12}}/> : <span>{alt}</span>;
}
