'use client';
import {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {usePrincipalNameState} from '../_components/PrincipalName';
import type {Theme} from '../../lib/theme';
import {lightBtn} from './ui';

// المقاسات بنسبة عرض الشهادة (cqw)، فتظهر المعاينة على الجوال مثل الورقة المطبوعة تمامًا.
const CSS = `
.cert-view{position:fixed;inset:0;z-index:70;background:#dfe6ea;overflow:auto;padding:12px;box-sizing:border-box}
.cert-box{container-type:inline-size;max-width:1000px;margin:12px auto 0}
.cert{box-sizing:border-box;aspect-ratio:270/188;padding:1.6cqw;background:white;color:#22313a;text-align:center;border:.9cqw solid var(--c)}
.cert-in{box-sizing:border-box;height:100%;padding:2.4cqw 5cqw;border:.25cqw solid #c9a227;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden}
.cert p{margin:0;font-size:2.5cqw;line-height:1.8}
.cert h2{margin:0;font-size:6.4cqw;line-height:1.4;color:var(--c)}
.cert .who{font-size:4.8cqw;font-weight:800;line-height:1.5;color:#8a6a00;overflow-wrap:anywhere}
.cert .foot{display:flex;justify-content:space-between;gap:2cqw}
.cert .foot p{font-size:2.05cqw;line-height:1.7}
@media print{@page{size:A4 landscape;margin:10mm}body>*:not(.cert-view){display:none!important}.cert-view{position:static;padding:0;background:none;overflow:visible}.cert-tools{display:none!important}.cert-box{width:270mm;max-width:none;margin:0 auto;break-inside:avoid;break-after:page}.cert-box:last-child{break-after:auto}.cert{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
`;

/** شهادات شكر للطباعة: ورقة لكل طالب، مع مكان لتوقيع المعلم والمدير. */
export function Certificates({t, girls, names, reason, className, school, teacher, day, close}: {t: Theme; girls: boolean; names: string[]; reason: string; className: string; school: string; teacher: string | undefined; day: string; close: () => void}) {
  const [ready, setReady] = useState(false);
  const principal = usePrincipalNameState();
  const loading = principal === undefined || teacher === undefined;
  useEffect(() => {
    setReady(true);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [close]);
  if (!ready) return null;
  const dots = '......................';
  const date = new Date(`${day}T00:00`).toLocaleDateString('ar-SA-u-ca-islamic-umalqura', {day: 'numeric', month: 'long', year: 'numeric'});
  return createPortal(
    <div className="cert-view" role="dialog" aria-modal="true" aria-label="شهادة شكر" dir="rtl" style={{'--c': t.primary} as React.CSSProperties}>
      <style>{CSS}</style>
      <div className="cert-tools" style={{display: 'flex', gap: 8, justifyContent: 'center'}}>
        <button type="button" autoFocus aria-disabled={loading} onClick={() => { if (!loading) window.print(); }} style={{...lightBtn(t, true), padding: '0 28px', opacity: loading ? .5 : 1}}>{loading ? 'جارٍ تجهيز الشهادة...' : 'طباعة'}</button>
        <button type="button" onClick={close} style={lightBtn(t)}>إغلاق</button>
      </div>
      {names.map(n => (
        <div className="cert-box" key={n}><div className="cert"><div className="cert-in">
          <p><b>{school}</b></p>
          <h2>شهادة شكر وتقدير</h2>
          <p>{girls ? 'يسرّنا أن نقدّم هذه الشهادة إلى الطالبة' : 'يسرّنا أن نقدّم هذه الشهادة إلى الطالب'}</p>
          <div className="who">{n}</div>
          <p>{className}<br/>تقديرًا {girls ? 'لها' : 'له'} على <b>{reason}</b><br/>مع تمنياتنا {girls ? 'لها' : 'له'} بدوام التوفيق والنجاح</p>
          <div className="foot">
            <p><b>{girls ? 'المعلمة' : 'المعلم'}</b><br/>{teacher === undefined ? '...' : teacher || dots}<br/>التوقيع: {dots}</p>
            <p><br/>{date}</p>
            <p><b>{girls ? 'مديرة المدرسة' : 'مدير المدرسة'}</b><br/>{principal === undefined ? '...' : principal || dots}<br/>التوقيع: {dots}</p>
          </div>
        </div></div></div>
      ))}
    </div>, document.body);
}
