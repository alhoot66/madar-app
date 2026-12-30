'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';

// زر بريد عائم أسفل يمين الشاشة ومعه «اتصل بنا» مكتوبة (طلب المستخدم 2026-12-26)، ليصل إلينا من تعذر عليه الدخول
// أو التسجيل. يظهر في صفحات ما قبل الدخول فقط،
// حتى لا يغطي أزرار صفحات العمل مثل حفظ الغياب. وبعد الدخول يوجد «اتصل بنا» في القائمة الرئيسية.
const PAGES = ['/login', '/register', '/register-staff', '/register-solo', '/forgot-password', '/reset-password', '/change-password', '/join', '/s'];

export function ContactButton() {
  const path = (usePathname() ?? '').replace(/\/+$/, '');
  return PAGES.includes(path) ? <Floating/> : null;
}

function Floating() {
  return <>
    {/* فراغ أسفل الصفحة حتى يبقى آخر زر فيها مكشوفًا، و--float-space لصفحة الدخول الثابتة. */}
    <style>{`
@media (max-width: 760px) { :root { --float-space: 70px; } }
@media print { .contact-float, .contact-space { display: none !important; } }`}</style>
    <div className="contact-space" style={{height: 70}}/>
    <Link href="/contact" className="contact-float"
      style={{position: 'fixed', right: 18, bottom: 'calc(18px + env(safe-area-inset-bottom, 0px))', zIndex: 40, minHeight: 52, padding: '0 18px', boxSizing: 'border-box', borderRadius: 999, background: '#0b7a3b', color: 'white', textDecoration: 'none', fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 10, boxShadow: '0 4px 14px rgba(0,0,0,0.3)'}}>
      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/></svg>
      اتصل بنا
    </Link>
  </>;
}

/** سطر «اتصل بنا» داخل بطاقة الدخول نفسها. */
export function ContactLine({color}: {color: string}) {
  return <p style={{textAlign: 'center', margin: '18px 0 0', paddingTop: 16, borderTop: '1px solid #e2e8f0', fontSize: 15, color: '#334155'}}>ما قدرت تدخل أو تسجّل؟ <Link href="/contact" style={{color, fontWeight: 700}}>اتصل بنا</Link></p>;
}
