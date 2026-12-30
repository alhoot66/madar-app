'use client';
import {WEEKDAYS} from '../../lib/schedule';
import {periodName} from '../../lib/bell';
import {PrincipalName} from './PrincipalName';

export type PrintCell = {subject: string; teacher: string} | null;

/** ورقة طباعة جدول فصل واحد: ترويسة، جدول الأيام والحصص، وتوقيعات. */
export function ClassTimetablePrint({
  school, className, stage, girls, logoSrc = '/brand/logo.png', periods, cells, principalName,
}: {
  school: string;
  className: string;
  stage?: string | null;
  girls: boolean;
  logoSrc?: string;
  periods: number[];
  cells: Record<string, PrintCell>;
  principalName?: string;
}) {
  const ink = girls ? '#5e3268' : '#1c2b28';
  const head = girls ? '#8a4f99' : '#0f6b4f';
  const shade = girls ? '#f6eef8' : '#eef3f1';
  const line = girls ? '#8a4f99' : '#1c2b28';
  return (
    <article className="class-print-sheet" dir="rtl" style={{color: ink, background: 'white', padding: '0 2px', fontFamily: 'Tahoma, Arial, sans-serif'}}>
      <style>{`
        .class-print-sheet { display: none; }
        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          .class-print-sheet { display: block !important; }
          .class-print-sheet * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        }
      `}</style>
      <header style={{display: 'grid', gridTemplateColumns: '68px 1fr 68px', alignItems: 'center', gap: 12, borderBottom: `3px solid ${head}`, paddingBottom: 8}}>
        <img src={logoSrc} alt="شعار مدار" width={60} height={60} style={{width: 60, height: 60, objectFit: 'contain'}}/>
        <div style={{textAlign: 'center'}}>
          <div style={{fontSize: 13, fontWeight: 700}}>{school || 'المدرسة'}</div>
          <h1 style={{margin: '4px 0 0', fontSize: 20, lineHeight: 1.2}}>جدول حصص الفصل</h1>
          <div style={{marginTop: 2, fontSize: 17, fontWeight: 800}}>{className}</div>
          {stage ? <div style={{fontSize: 13, marginTop: 1}}>{stage}</div> : null}
        </div>
        <img src="/brand/moe.png" alt="شعار وزارة التعليم" width={60} height={60} style={{width: 60, height: 60, objectFit: 'contain', justifySelf: 'end'}}/>
      </header>
      <table style={{width: '100%', borderCollapse: 'collapse', marginTop: 10, tableLayout: 'fixed'}}>
        <thead>
          <tr>
            <th style={{width: '12%', border: `1.5px solid ${line}`, background: head, color: 'white', padding: '5px 4px', fontSize: 13}}>الحصة</th>
            {WEEKDAYS.map(day => (
              <th key={day} style={{border: `1.5px solid ${line}`, background: head, color: 'white', padding: '5px 4px', fontSize: 13}}>{day}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {periods.map(period => (
            <tr key={period} style={{height: 40}}>
              <th scope="row" style={{border: `1.5px solid ${line}`, background: shade, padding: 3, fontSize: 12}}>{periodName(period)}</th>
              {WEEKDAYS.map((day, di) => {
                const cell = cells[`${di}-${period}`];
                return (
                  <td key={day} style={{border: `1.5px solid ${line}`, padding: '4px 6px', textAlign: 'center', verticalAlign: 'middle', height: 40, background: 'white'}}>
                    {cell ? <><div style={{fontSize: 13, fontWeight: 800, lineHeight: 1.25}}>{cell.subject}</div><div style={{fontSize: 11, marginTop: 1}}>{cell.teacher}</div></> : <span style={{color: '#666'}}>—</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <footer style={{display: 'flex', justifyContent: 'space-between', marginTop: 12, padding: '0 24px', textAlign: 'center', fontSize: 13}}>
        <div>
          <b>{girls ? 'وكيلة الشؤون التعليمية' : 'وكيل الشؤون التعليمية'}</b>
          <div style={{marginTop: 18}}>التوقيع: ........................</div>
        </div>
        <div>
          <b>{girls ? 'مديرة المدرسة' : 'مدير المدرسة'}</b>
          <div style={{marginTop: 4}}>{principalName ?? <PrincipalName fallback="........................"/>}</div>
          <div style={{marginTop: 10}}>التوقيع: ........................</div>
        </div>
      </footer>
    </article>
  );
}
