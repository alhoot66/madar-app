'use client';
import type {Theme} from '../../lib/theme';
import {ANALYSIS_CSS, LOW, printAnalysis} from './analysis-print';
import {PrintHeader, Signatures, btnStyle, cardStyle, cellStyle, tableStyle} from './PrincipalShell';

/** came = حاضر + متأخر، total = كل السجلات، days = الأيام التي رُصد فيها الفصل. */
export type ClassAttendance = {id: string; name: string; students: number; came: number; total: number; days: number};

const pct = (a: number, b: number) => Math.round(a / b * 1000) / 10;

// ورقة واحدة حتى بالعرض: مسافات أضيق عند الطباعة.
const PRINT_FIT = `@media print{#attendance-analysis td,#attendance-analysis th{padding:3px 8px!important}#attendance-analysis h2{font-size:17px;margin:2px 0!important}#attendance-analysis h3{font-size:14px;margin:2px 0!important}#attendance-analysis .aa-tiles{margin-bottom:8px!important}#attendance-analysis .aa-tiles>div{padding:4px 8px!important}#attendance-analysis .aa-tiles b{font-size:18px!important}#attendance-analysis .aa-follow{margin-top:8px!important;line-height:1.6!important;font-size:13px}#attendance-analysis>.print-only:last-child{margin-top:12px!important;font-size:13px;break-inside:avoid}}`;

function Bar({value, color}: {value: number; color: string}) {
  return <svg width="100%" height="14" aria-hidden style={{display: 'block'}}><rect width="100%" height="14" rx="4" fill="#edf1f4"/>{value > 0 && <rect x={`${100 - value}%`} width={`${value}%`} height="14" rx="4" fill={color}/>}</svg>;
}

/** تحليل الحضور الشهري لكل الفصول، حسابًا داخل الجهاز. يوضح اكتمال الرصد لأن النسبة وحدها قد تُبنى على أيام قليلة. */
export function AttendanceAnalysis({rows: all, schoolDays, subtitle, school, theme: t, girls}: {
  rows: ClassAttendance[]; schoolDays: number; subtitle: string; school?: string | null; theme: Theme; girls: boolean;
}) {
  const rows = all.filter(r => r.students > 0);
  const done = rows.filter(r => r.total > 0).map(r => ({...r, rate: pct(r.came, r.total)})).sort((a, b) => b.rate - a.rate || b.days - a.days);
  if (!done.length || schoolDays < 1) return null;
  const none = rows.filter(r => !r.total);
  const few = done.filter(r => r.days < schoolDays / 2);
  const total = done.reduce((n, r) => n + r.total, 0);
  const rate = pct(done.reduce((n, r) => n + r.came, 0), total);
  const covered = Math.min(100, pct(rows.reduce((n, r) => n + Math.min(r.days, schoolDays), 0), rows.length * schoolDays));
  const best = done[0], worst = done[done.length - 1];
  const word = girls ? 'طالبة' : 'طالب';
  const of = (n: number) => `${n} من ${schoolDays}`;
  const mid: React.CSSProperties = {...cellStyle, verticalAlign: 'middle'}, num: React.CSSProperties = {...mid, textAlign: 'center', whiteSpace: 'nowrap'};
  const tiles: [string, string, string][] = [
    ['نسبة الحضور العامة', `${rate}%`, `من ${total} سجلًا`],
    ...(best.rate > worst.rate ? [
      ['أعلى فصل حضورًا', `${best.rate}%`, `${best.name} · رُصد ${of(best.days)}`],
      ['أقل فصل حضورًا', `${worst.rate}%`, `${worst.name} · رُصد ${of(worst.days)}`],
    ] as [string, string, string][] : []),
    ['اكتمال الرصد', `${covered}%`, 'من الأيام الدراسية لكل الفصول'],
  ];
  return <section id="attendance-analysis" className="print-analysis" style={cardStyle}>
    <style>{ANALYSIS_CSS + PRINT_FIT}</style>
    <PrintHeader school={school} title="تحليل الحضور الشهري" subtitle={subtitle}/>
    <div className="no-print" style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12}}>
      <b style={{flex: 1, minWidth: 160, fontSize: 18}}>تحليل الحضور</b>
      <button type="button" onClick={() => printAnalysis('analysis')} style={btnStyle(t)}>طباعة التحليل</button>
      <button type="button" onClick={() => printAnalysis('both')} style={btnStyle(t)}>طباعة الملخص مع التحليل</button>
    </div>
    {covered < 50 && <p style={{margin: '0 0 12px', color: '#8a5200', fontWeight: 700}}>تنبيه: الرصد غير مكتمل، فالنسب هنا مبنية على أيام قليلة ولا تمثل الشهر كله.</p>}
    <div className="aa-tiles" style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, marginBottom: 14}}>
      {tiles.map(([label, value, note]) => <div key={label} style={{border: '1px solid #d9e4ea', borderRadius: 12, padding: '10px 12px', textAlign: 'center'}}>
        <span style={{fontSize: 13, color: '#4a6072'}}>{label}</span><br/><b style={{fontSize: 24}}>{value}</b><br/><small style={{color: '#4a6072'}}>{note}</small></div>)}
    </div>
    <table style={tableStyle}>
      <thead><tr style={{background: t.soft}}><th style={mid}>الفصل</th><th style={{...mid, width: '30%'}} colSpan={2}>نسبة الحضور</th><th style={{...mid, width: '30%'}} colSpan={2}>أيام الرصد من {schoolDays}</th></tr></thead>
      <tbody>{done.map(r => <tr key={r.id}><td style={mid}>{r.name}</td>
        <td style={num}><b>{r.rate}%</b></td><td style={{...mid, width: '24%'}}><Bar value={r.rate} color={t.primary}/></td>
        <td style={num}><b>{r.days}</b></td><td style={{...mid, width: '24%'}}><Bar value={Math.min(100, r.days / schoolDays * 100)} color={r.days < schoolDays / 2 ? LOW : t.primary}/></td></tr>)}
      </tbody>
    </table>
    {(none.length > 0 || few.length > 0) && <div className="aa-follow" style={{marginTop: 14, lineHeight: 1.9}}>
      <b>فصول تحتاج متابعة في الرصد</b>
      {none.length > 0 && <div><b style={{color: LOW}}>لم يُرصد حضورها هذا الشهر:</b> {none.map(r => `${r.name} (${r.students} ${word})`).join('، ')}</div>}
      {few.length > 0 && <div><b style={{color: '#8a5200'}}>رُصدت في أقل من نصف الأيام:</b> {few.map(r => `${r.name} (${of(r.days)})`).join('، ')}</div>}
    </div>}
    <small style={{color: '#4a6072', display: 'block', marginTop: 8}}>نسبة الحضور = (حاضر + متأخر) ÷ السجلات المرصودة. الأيام غير المرصودة لا تُحسب غيابًا.</small>
    <Signatures girls={girls} who={['deputy', 'admin']}/>
  </section>;
}
