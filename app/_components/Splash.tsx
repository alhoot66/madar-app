'use client';
import {useEffect, useState} from 'react';
import {IS_PRINCIPAL_APP} from '../../lib/variant';

// الشاشة الافتتاحية لبرنامجَي سطح المكتب: مقطع الشعار المتحرك الذي أرسله صاحب البرنامج
// (أخضر للمعلمين، كحلي للإدارة)، ثم اسم البرنامج وسطر الحقوق. تظهر عند فتح البرنامج مرة في كل جلسة، وتختفي وحدها أو بالنقر.
const SHOW_MS = 4500;
const FADE_MS = 500;
const SEEN_KEY = 'madar_splash_seen';
// النص كما اختاره صاحب البرنامج للشاشة الافتتاحية (الصورتان المرجعيتان).
const SPLASH_TITLE = IS_PRINCIPAL_APP ? 'مدار الإدارة المدرسية' : 'مدار المعلمين';
const SPLASH_CREDIT = ['برمجة وتطوير سعيد سعدي القرني', 'بإشراف محمد ال قريزيح'] as const;
const VIDEO = IS_PRINCIPAL_APP ? '/splash/principal' : '/splash/teacher';
// لون خلفية الشاشة مطابق لحواف المقطع حتى يذوب فيها.
const BG = IS_PRINCIPAL_APP
  ? 'radial-gradient(circle at 50% 38%,#0b1736 0%,#081230 45%,#040a1f 100%)'
  : 'radial-gradient(circle at 50% 38%,#122d2e 0%,#0e2829 45%,#091d20 100%)';

export function Splash() {
  const [phase, setPhase] = useState<'show' | 'fade' | 'gone'>('show');

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SEEN_KEY)) { setPhase('gone'); return; }
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {}
    const t1 = setTimeout(() => setPhase('fade'), SHOW_MS);
    const t2 = setTimeout(() => setPhase('gone'), SHOW_MS + FADE_MS);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  if (phase === 'gone') return null;
  const skip = () => { setPhase('fade'); setTimeout(() => setPhase('gone'), FADE_MS); };
  return (
    <div onClick={skip} role="presentation" style={{
      position: 'fixed', inset: 0, zIndex: 9999, display: 'grid', placeItems: 'center', overflow: 'hidden', cursor: 'pointer',
      background: BG, color: '#fff',
      opacity: phase === 'fade' ? 0 : 1, transition: `opacity ${FADE_MS}ms ease`,
    }}>
      <main style={{width: 'min(94vw,640px)', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center'}}>
        <video src={`${VIDEO}.mp4`} poster={`${VIDEO}.jpg`} autoPlay muted loop playsInline aria-label="شعار مدار المتحرك" style={{
          width: 'min(100%,46vh,420px)', aspectRatio: '1/1', display: 'block', objectFit: 'cover',
          WebkitMaskImage: 'radial-gradient(closest-side,#000 86%,transparent 100%)', maskImage: 'radial-gradient(closest-side,#000 86%,transparent 100%)',
        }}/>
        <h1 style={{margin: '-6px 0 0', fontWeight: 700, fontSize: 'clamp(34px,8vw,60px)', lineHeight: 1.25, background: 'linear-gradient(180deg,#f1dcae,#c9a469)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent'}}>{SPLASH_TITLE}</h1>
        {IS_PRINCIPAL_APP ? <div aria-hidden="true" style={{display: 'flex', alignItems: 'center', gap: 8, width: 'min(70%,380px)', margin: '14px 0 16px'}}>
          <i style={{flex: 1, height: 1, background: 'linear-gradient(90deg,transparent,#c9a469,transparent)'}}/>
          <b style={{width: 7, height: 7, transform: 'rotate(45deg)', background: '#c9a469'}}/>
          <b style={{width: 7, height: 7, transform: 'rotate(45deg)', background: '#c9a469'}}/>
          <i style={{flex: 1, height: 1, background: 'linear-gradient(90deg,transparent,#c9a469,transparent)'}}/>
        </div> : <div style={{height: 18}}/>}
        <p style={{margin: 0, fontWeight: 600, fontSize: 'clamp(15px,3.4vw,21px)', lineHeight: 1.8, color: '#e9e4d6'}}>
          <span style={{display: 'block'}}>{SPLASH_CREDIT[0]}</span>
          <span style={{display: 'block'}}>{SPLASH_CREDIT[1]}</span>
        </p>
      </main>
    </div>
  );
}
