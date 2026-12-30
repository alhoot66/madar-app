'use client';
import {useEffect, useState} from 'react';
import {DOT_ORBIT, PRINCIPAL_MARK, TEACHER_MARK} from '../../lib/brandMark';
import {IS_PRINCIPAL_APP} from '../../lib/variant';

// الشاشة الافتتاحية لنسختي المعلمين والإدارة: شعار صاحب البرنامج يتحرك (رسم SVG بلا مقطع فيديو)،
// ثم سطر الحقوق. تظهر عند فتح البرنامج مرة في كل جلسة، وتختفي وحدها أو بالنقر.
const SHOW_MS = 4500;
const FADE_MS = 500;
const SEEN_KEY = 'madar_splash_seen';
// النص كما اختاره صاحب البرنامج للشاشة الافتتاحية (الصورتان المرجعيتان).
const SPLASH_TITLE = IS_PRINCIPAL_APP ? 'مدار الإدارة المدرسية' : 'مدار المعلمين';
const SPLASH_CREDIT = ['برمجة وتطوير سعيد سعدي القرني', 'بإشراف محمد ال قريزيح'] as const;
const MARK = IS_PRINCIPAL_APP ? PRINCIPAL_MARK : TEACHER_MARK;
const BG = 'radial-gradient(circle at 50% 40%,#ffffff 0%,#f7fafc 50%,#e6eef4 100%)';

// ترتيب الحركة: يُرسم المدار، ينفتح الكتاب، تدور النقطة إلى مكانها، ثم يظهر الاسم. الإطار الأخير هو الشعار نفسه.
const CSS = `
@keyframes ms-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes ms-open{from{transform:scaleX(0);opacity:0}30%{opacity:1}to{transform:none;opacity:1}}
@keyframes ms-up{from{transform:translateY(26px);opacity:0}to{transform:none;opacity:1}}
@keyframes ms-in{from{opacity:0}to{opacity:1}}
@keyframes ms-orbit{${DOT_ORBIT}}
.ms-draw{stroke-dasharray:1;animation:ms-draw 1.3s ease-in-out .1s both}
.ms-open{transform-origin:512px 500px;animation:ms-open .9s cubic-bezier(.2,.8,.3,1) .5s both}
.ms-dot{animation:ms-in .3s ease both,ms-orbit 2.4s linear both}
.ms-word{animation:ms-up .7s ease-out 1.5s both}
.ms-role{animation:ms-up .7s ease-out 1.8s both}
.ms-credit{animation:ms-in .7s ease-out 2.1s both}
@media (prefers-reduced-motion:reduce){.ms-draw,.ms-open,.ms-dot,.ms-word,.ms-role,.ms-credit{animation:none}}
`;

function AnimatedLogo() {
  const m = MARK;
  return (
    <svg viewBox="186 214 670 625" role="img" aria-label={SPLASH_TITLE} fillRule="evenodd" style={{width: 'min(86vw,52vh,440px)', display: 'block', overflow: 'visible'}}>
      <mask id="ms-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024">
        <ellipse className="ms-draw" cx="521" cy="390" rx="310" ry="99" pathLength={1} transform="rotate(-17.9 521 390)" fill="none" stroke="#fff" strokeWidth="90"/>
      </mask>
      <clipPath id="ms-left"><path d="M0 0H323V470H480L514 512V1024H0Z"/></clipPath>
      <clipPath id="ms-page"><path d="M318 0H1024V1024H514V516L480 486H318Z"/></clipPath>
      <g mask="url(#ms-mask)">
        <path d={m.ring} fill={m.blue} clipPath="url(#ms-left)"/>
        <path d={m.orbit} fill={m.green}/>
      </g>
      <g className="ms-open">
        <path d={m.ring} fill={m.blue} clipPath="url(#ms-page)"/>
        <path d={m.pageL} fill={m.blue}/>
        <path d={m.pageR} fill={m.green}/>
      </g>
      <path className="ms-dot" d={m.dot} fill={m.blue}/>
      <path className="ms-word" d={m.word} fill={m.blue}/>
      <path className="ms-role" d={m.role} fill={m.green}/>
    </svg>
  );
}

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
      background: BG, color: '#0b2c3d',
      opacity: phase === 'fade' ? 0 : 1, transition: `opacity ${FADE_MS}ms ease`,
    }}>
      <style dangerouslySetInnerHTML={{__html: CSS}}/>
      <main style={{width: 'min(94vw,640px)', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center'}}>
        <AnimatedLogo/>
        <div style={{height: 22}}/>
        <p className="ms-credit" style={{margin: 0, fontWeight: 600, fontSize: 'clamp(15px,3.4vw,21px)', lineHeight: 1.8, color: '#3d566b'}}>
          <span style={{display: 'block'}}>{SPLASH_CREDIT[0]}</span>
          <span style={{display: 'block'}}>{SPLASH_CREDIT[1]}</span>
        </p>
      </main>
    </div>
  );
}
