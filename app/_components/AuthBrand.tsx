import {APP_TITLE, LOGO_SRC} from '../../lib/variant';

/** شعار مدار واسم البرنامج لصفحات الدخول والتسجيل واستعادة كلمة المرور. */
export function AuthBrand({title, subtitle}: {title?: string; subtitle?: string}) {
  return (
    <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginBottom: 18, textAlign: 'center'}}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={LOGO_SRC} alt="شعار مدار" style={{height: 90, maxWidth: '100%', objectFit: 'contain', borderRadius: 10}}/>
      <div style={{fontSize: 13, color: '#334155'}}>نظام مدرسي مستقل</div>
      <strong style={{fontSize: 18, color: 'var(--d-side, #0b2c3d)'}}>{APP_TITLE}</strong>
      {title && <h1 style={{margin: '8px 0 0', fontSize: 24, color: 'inherit'}}>{title}</h1>}
      {subtitle && <p style={{margin: 0, color: '#4a6072', lineHeight: 1.8}}>{subtitle}</p>}
    </div>
  );
}
