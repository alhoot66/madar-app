'use client';
import {PrincipalMarks} from './PrincipalMarks';
import {WEEKDAYS} from '../../lib/schedule';
import {periodName} from '../../lib/bell';

export type TeacherWeekSheet = {
  id: string;
  /** اسم المعلم، ويُترك فارغًا إن لم يُعرف. */
  name: string;
  /** «يوم-حصة» ← الفصل والمادة، أو سبب تلوين الخانة. */
  cells: Record<string, {title: string; note?: string; kind?: 'clash' | 'blocked'}>;
  load: number;
  /** وقت الحصة، وقد يضم أكثر من مرحلة يفصل بينها «|». */
  time: (period: number) => string;
};

// ارتفاع كل جدول ثابت (نحو ١١٥ مم)، فتتسع ورقة A4 لجدولين بالطول، ويكفي الجدول الواحد أن يُطبع بالعرض أيضًا
// لأن سفاري قد يتجاهل اتجاه الورقة المطلوب.
const CSS = `
.teacher-sheets { color: black; background: white; direction: rtl; padding: 0 2px; }
.teacher-sheet { padding: 0 0 5mm; break-inside: avoid; }
.teacher-sheet + .teacher-sheet { border-top: 1px dashed #999; padding-top: 5mm; }
.teacher-sheet header { display: grid; grid-template-columns: 1fr auto 1fr; gap: 8px; align-items: end; font-size: 12px; margin-bottom: 1.5mm; }
.teacher-sheet h2 { margin: 0; font-size: 16px; text-align: center; color: black; }
.teacher-sheet table { width: 100%; min-width: 0; border-collapse: collapse; table-layout: fixed; }
.teacher-sheet th, .teacher-sheet td { border: 1px solid #555; padding: 0 1px; text-align: center; vertical-align: middle; font-size: 12px; line-height: 1.2; overflow: hidden; }
.teacher-sheet thead th { background: #e9eef2; height: 6mm; }
.teacher-sheet tbody th { background: #f4f6f8; }
.teacher-sheet small { display: block; font-size: 10.5px; font-weight: 400; }
.teacher-sheet .hour { font-size: 9px; direction: ltr; white-space: nowrap; }
.teacher-sheet .hour.two { font-size: 8px; }
.teacher-sheet .clash { background: #fde2e2; color: #a12222; }
.teacher-sheet .blocked { background: #eee; color: #555; }
.teacher-sheet footer { margin-top: 2mm; font-size: 12px; text-align: end; }
@media print {
  @page { size: A4 portrait; margin: 10mm; }
  .teacher-sheet { padding-bottom: 6mm; }
  .teacher-sheet:nth-child(even) { border-top: 1px dashed #999; padding-top: 6mm; }
  .teacher-sheet:nth-child(odd) { border-top: 0; padding-top: 0; }
  .teacher-sheet:nth-child(odd):not(:first-child) { break-before: page; }
  .teacher-sheet * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
}`;

/** جداول المعلمين للطباعة: لكل معلم جدوله، وكل جدولين في ورقة A4. */
export function TeacherWeekPrint({sheets, periods, school, girls, principal, className}: {
  sheets: TeacherWeekSheet[];
  periods: number[];
  school?: string | null;
  girls: boolean;
  /** اسم المدير تحت الجدول بلا توقيع، ويُترك فارغًا لإخفائه. */
  principal?: string;
  className?: string;
}) {
  const row = `${Math.min(11, 77 / Math.max(periods.length, 1))}mm`;
  return (
    <>
    <style>{CSS}</style>
    <div className={`teacher-sheets ${className ?? ''}`}>
      {sheets.map(s => (
        <article key={s.id} className="teacher-sheet">
          <header>
            <span>{school}</span>
            <h2>{girls ? 'جدول المعلمة' : 'جدول المعلم'}{s.name ? `: ${s.name}` : ''}</h2>
            <span style={{textAlign: 'end'}}>عدد الحصص: {s.load}</span>
          </header>
          <table>
            <colgroup><col style={{width: '15%'}}/>{WEEKDAYS.map(d => <col key={d}/>)}</colgroup>
            <thead><tr><th>الحصة</th>{WEEKDAYS.map(d => <th key={d}>{d}</th>)}</tr></thead>
            <tbody>
              {periods.map(p => (
                <tr key={p} style={{height: row}}>
                  <th scope="row">{periodName(p)}{s.time(p).split(' | ').filter(Boolean).map(x => {
                    const cut = x.indexOf(': ');
                    return <small key={x} className={cut < 0 ? 'hour' : 'hour two'}>{cut < 0 ? x : <><bdi>{x.slice(0, cut)}</bdi> {x.slice(cut + 2).replace(' – ', '–')}</>}</small>;
                  })}</th>
                  {WEEKDAYS.map((d, di) => {
                    const c = s.cells[`${di}-${p}`];
                    return <td key={d} className={c?.kind}>{c && <><b>{c.title}</b>{c.note && <small>{c.note}</small>}</>}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {principal && <footer><b>{girls ? 'مديرة المدرسة' : 'مدير المدرسة'}:</b> {principal}<PrincipalMarks compact/></footer>}
        </article>
      ))}
    </div>
    </>
  );
}
