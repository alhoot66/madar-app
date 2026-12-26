import type {Metadata} from 'next';
import Link from 'next/link';
import {APP_TITLE, LOGO_SRC} from '../lib/variant';

export const metadata: Metadata = {
  title: 'الصفحة غير موجودة | مَدَار',
  description: 'الرابط غير موجود. ارجع إلى الصفحة الرئيسية لمنصة مدار.',
};

/** صفحة 404 عربية بدل رسالة Next.js الإنجليزية. */
export default function NotFound() {
  return (
    <main style={{maxWidth: 460, margin: '10vh auto', padding: 28, background: 'white', borderRadius: 18, textAlign: 'center', color: '#0b2c3d', width: 'calc(100% - 32px)', boxSizing: 'border-box'}}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={LOGO_SRC} alt="شعار مدار" style={{height: 90, maxWidth: '100%', objectFit: 'contain', borderRadius: 10}}/>
      <p style={{margin: '12px 0 0', fontSize: 13, color: '#334155'}}>نظام مدرسي مستقل</p>
      <h1 style={{margin: '10px 0 8px', fontSize: 26}}>الصفحة غير موجودة</h1>
      <p style={{margin: '0 0 22px', lineHeight: 1.9, color: '#4a6072'}}>
        الرابط الذي فتحته غير صحيح أو نُقلت الصفحة. يمكنك العودة إلى الصفحة الرئيسية لـ {APP_TITLE}.
      </p>
      <Link href="/" style={{display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 48, padding: '0 22px', borderRadius: 12, background: 'var(--d-main, #0e7490)', color: 'white', textDecoration: 'none', fontWeight: 700}}>
        العودة إلى الصفحة الرئيسية
      </Link>
    </main>
  );
}
