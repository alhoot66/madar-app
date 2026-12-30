import type {ReactNode} from 'react';
import type {Theme} from '../../lib/theme';
import {MUTED} from './ui';

// رسوم بسيطة مرسومة هنا، حتى يعمل الشرح دون صور خارجية ودون اتصال.
const draw = (body: ReactNode) => <svg viewBox="0 0 48 48" width="46" height="46" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{body}</svg>;
const SITE = draw(<><rect x="5" y="9" width="38" height="30" rx="4"/><path d="M5 17h38M10 13h.01M15 13h.01"/><path d="M16 28h16M24 22v12"/></>);
const DOWNLOAD = draw(<><path d="M12 5h17l8 8v14M12 5v38h12"/><path d="M29 5v8h8M34 31v12M28 38l6 6 6-6"/></>);
const FILES = draw(<><path d="M5 14a3 3 0 0 1 3-3h10l4 5h18a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z"/><path d="M24 22v11M19 28l5 5 5-5"/></>);
const PICK = draw(<><path d="M24 13c-4-4-10-5-18-5v28c8 0 14 1 18 5 4-4 10-5 18-5V8c-8 0-14 1-18 5zM24 13v28"/><path d="M30 24l3 3 5-6"/></>);

/** شرح مصوّر قصير لإضافة الكتاب: من بوابة عين إلى داخل مدار. */
export function BookGuide({t, girls, site, button}: {t: Theme; girls: boolean; site: string; button: string}) {
  const steps: [ReactNode, ReactNode, string][] = [
    [SITE, <>{girls ? 'افتحي' : 'افتح'} <a href={site} target="_blank" rel="noreferrer" style={{color: t.primary}}>بوابة عين الرسمية</a></>, girls ? 'اختاري المرحلة والصف والفصل والمادة.' : 'اختر المرحلة والصف والفصل والمادة.'],
    [DOWNLOAD, girls ? 'حمّلي الكتاب' : 'حمّل الكتاب', 'ملف الكتاب يكون بصيغة PDF.'],
    [FILES, girls ? 'احفظيه في الجهاز' : 'احفظه في الجهاز', `في الآيباد والآيفون: إذا انفتح الكتاب بدل أن يُحفظ، ${girls ? 'اضغطي' : 'اضغط'} زر المشاركة ثم «حفظ في الملفات».`],
    [PICK, girls ? 'ارجعي إلى هنا' : 'ارجع إلى هنا', `${girls ? 'اضغطي' : 'اضغط'} «${button}» ${girls ? 'واختاري' : 'واختر'} الكتاب من الملفات.`],
  ];
  return (
    <ol style={{listStyle: 'none', margin: '12px 0', padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8}}>
      {steps.map(([icon, title, text], i) => (
        <li key={i} style={{padding: 12, borderRadius: 14, background: t.soft, border: `1px solid ${t.accent}`, textAlign: 'center', color: t.primary}}>
          {icon}
          <b style={{display: 'block', marginTop: 4}}>{i + 1}. {title}</b>
          <span style={{display: 'block', marginTop: 4, color: MUTED, fontSize: 14, lineHeight: 1.7}}>{text}</span>
        </li>
      ))}
    </ol>
  );
}
