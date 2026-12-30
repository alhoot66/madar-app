'use client';
import type {Theme} from '../../lib/theme';
import {Columns, Donut} from './charts';
import {ANALYSIS_CSS, LOW, printAnalysis} from './analysis-print';
import {PrintHeader, Signatures, btnStyle, cardStyle} from './PrincipalShell';

/** total = كل السجلات، days = الأيام التي رُصد فيها الفصل. */
export type ClassAttendance = {id: string; name: string; students: number; present: number; late: number; excused: number; absent: number; total: number; days: number};

const pct = (a: number, b: number) => Math.round(a / b * 1000) / 10;

// ورقة واحدة حتى بالعرض: مسافات أضيق عند الطباعة.
const PRINT_FIT = `@media print{#attendance-analysis h2{font-size:17px;margin:2px 0!important}#attendance-analysis h3{font-size:14px;margin:2px 0!important}#attendance-analysis .aa-tiles{margin-bottom:8px!important}#attendance-analysis .aa-tiles>div{padding:4px 8px!important}#attendance-analysis .aa-tiles b{font-size:18px!important}#attendance-analysis .aa-follow{margin-top:8px!important;line-height:1.6!important;font-size:13px}#attendance-analysis>.print-only:last-child{margin-top:12px!important;font-size:13px;break-inside:avoid}}@media print and (orientation:portrait){#attendance-analysis .pa-row{flex-wrap:wrap!important}#attendance-analysis .pa-row>figure{flex:1 1 100%!important}}`;

/** تحليل الحضور الشهري لكل الفصول، حسابًا داخل الجهاز. يوضح اكتمال الرصد لأن النسبة وحدها قد تُبنى على أيام قليلة. */
export function AttendanceAnalysis({rows: all, schoolDays, subtitle, school, theme: t, girls}: {
  rows: ClassAttendance[]; schoolDays: number; subtitle: string; school?: string | null; theme: Theme; girls: boolean;
}) {
  const rows = all.filter(r => r.students > 0);
  const done = rows.filter(r => r.total > 0).map(r => ({...r, rate: pct(r.present + r.late, r.total)})).sort((a, b) => b.rate - a.rate || b.days - a.days);
  if (!done.length || schoolDays < 1) return null;
  const none = rows.filter(r => !r.total);
  const few = done.filter(r => r.days < schoolDays / 2);
  const sum = (k: 'present' | 'late' | 'excused' | 'absent' | 'total') => done.reduce((n, r) => n + r[k], 0);
  const total = sum('total');
  const rate = pct(sum('present') + sum('late'), total);
  const covered = Math.min(100, pct(rows.reduce((n, r) => n + Math.min(r.days, schoolDays), 0), rows.length * schoolDays));
  const best = done[0], worst = done[done.length - 1];
  const word = girls ? 'طالبة' : 'طالب';
  const of = (n: number) => `${n} من ${schoolDays}`;
  const part = (name: string, k: 'present' | 'late' | 'excused' | 'absent', color: string) => ({name, count: sum(k), percent: pct(sum(k), total), color});
  const rateOf = new Map(done.map(r => [r.id, r.rate]));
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
    <div className="pa-row">
      <Donut title="توزيع سجلات الحضور" center={`${rate}%`} unit="حضور" parts={[part('حاضر', 'present', t.primary), part('متأخر', 'late', '#d08a1d'), part('بعذر', 'excused', '#7d93b5'), part('غائب', 'absent', LOW)]}/>
      <Columns title="نسبة الحضور في كل فصل" max={100} columns={rows.map(r => { const v = rateOf.get(r.id); return {key: r.id, name: r.name, value: v ?? null, label: v == null ? 'لم يُرصد' : `${v}%`, note: v == null ? undefined : `رُصد ${of(r.days)}`, color: t.primary}; })}/>
    </div>
    {(none.length > 0 || few.length > 0) && <div className="aa-follow" style={{marginTop: 14, lineHeight: 1.9}}>
      <b>فصول تحتاج متابعة في الرصد</b>
      {none.length > 0 && <div><b style={{color: LOW}}>لم يُرصد حضورها هذا الشهر:</b> {none.map(r => `${r.name} (${r.students} ${word})`).join('، ')}</div>}
      {few.length > 0 && <div><b style={{color: '#8a5200'}}>رُصدت في أقل من نصف الأيام:</b> {few.map(r => `${r.name} (${of(r.days)})`).join('، ')}</div>}
    </div>}
    <small style={{color: '#4a6072', display: 'block', marginTop: 8}}>نسبة الحضور = (حاضر + متأخر) ÷ السجلات المرصودة. الأيام غير المرصودة لا تُحسب غيابًا.</small>
    <Signatures girls={girls} who={['deputy', 'admin']}/>
  </section>;
}
