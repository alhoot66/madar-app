'use client';
import {analyse} from '../../../lib/grade-analysis';
import type {Theme} from '../../../lib/theme';
import {Columns, Donut} from '../charts';
import {ANALYSIS_CSS, LOW, printAnalysis} from '../analysis-print';
import {PrintHeader, Signatures, btnStyle, cardStyle, cellStyle, tableStyle} from '../PrincipalShell';

const mix = (hex: string, k: number) => '#' + [1, 3, 5].map(i => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * k).toString(16).padStart(2, '0')).join('');

/** تحليل نتائج الكشف: المتوسط والأعلى والأقل، وعدد الطلاب في كل تصنيف، ورسم التوزيع. */
export function GradeAnalysis({sums, max, students, title, sub, teacher, school, theme: t, girls}: {
  sums: number[]; max: number; students: number; title: string; sub: string; teacher: string; school?: string | null; theme: Theme; girls: boolean;
}) {
  const a = analyse(sums, max);
  if (!a) return null;
  const shades = [t.primary, mix(t.primary, .74), mix(t.primary, .5), mix(t.primary, .28), LOW];
  const top = Math.max(...a.categories.map(c => c.count));
  const num: React.CSSProperties = {...cellStyle, textAlign: 'center', verticalAlign: 'middle'};
  const tiles: [string, string, string][] = [
    ['متوسط الفصل', String(a.average), `من ${max}`], ['أعلى درجة', String(a.high), `من ${max}`], ['أقل درجة', String(a.low), `من ${max}`],
    ['نصف الدرجة فأكثر', `${a.half.percent}%`, `${a.half.count} من ${a.count}`],
  ];
  const left = students - a.count;
  return <section id="grade-analysis" className="print-analysis" style={cardStyle}>
    <style>{ANALYSIS_CSS}</style>
    <PrintHeader school={school} title={`تحليل نتائج ${title}`} subtitle={sub}/>
    <div className="no-print" style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12}}>
      <b style={{flex: 1, minWidth: 160, fontSize: 18}}>تحليل النتائج</b>
      <button type="button" onClick={() => printAnalysis('analysis')} style={btnStyle(t)}>طباعة التحليل</button>
      <button type="button" onClick={() => printAnalysis('both')} style={btnStyle(t)}>طباعة الكشف مع التحليل</button>
    </div>
    {left > 0 && <p style={{margin: '0 0 12px', color: '#8a5200'}}>التحليل لمن اكتملت درجاتهم فقط: {a.count} من {students}.</p>}
    <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 10, marginBottom: 16}}>
      {tiles.map(([label, value, note]) => <div key={label} style={{border: '1px solid #d9e4ea', borderRadius: 12, padding: '10px 12px', textAlign: 'center'}}>
        <span style={{fontSize: 13, color: '#4a6072'}}>{label}</span><br/><b style={{fontSize: 26}}>{value}</b><br/><small style={{color: '#4a6072'}}>{note}</small></div>)}
    </div>
    <Columns title={`عدد ${girls ? 'الطالبات' : 'الطلاب'} في كل تصنيف`} max={top} height={130} columns={a.categories.map((c, i) => ({key: c.name, name: c.name, value: c.count, label: String(c.count), color: i === a.categories.length - 1 ? LOW : t.primary}))}/>
    <div className="pa-row" style={{marginTop: 18}}>
      <Donut title="توزيع التقديرات" center={a.count} unit={girls ? 'طالبة' : 'طالب'} parts={a.groups.map((g, i) => ({...g, color: shades[i]}))}/>
      <div style={{flex: '2 1 380px', minWidth: 0}}>
        <table style={tableStyle}>
          <thead><tr style={{background: t.soft}}><th style={cellStyle}>التصنيف</th><th style={num}>من درجة</th><th style={num}>العدد</th><th style={num}>النسبة</th></tr></thead>
          <tbody>{a.categories.map((c, i) => <tr key={c.name}><td style={{...cellStyle, verticalAlign: 'middle'}}>{c.name}</td><td style={num}>{i < a.categories.length - 1 ? c.from : `أقل من ${a.categories[i - 1].from}`}</td><td style={num}><b>{c.count}</b></td><td style={num}>{c.percent}%</td></tr>)}</tbody>
        </table>
      </div>
    </div>
    <Signatures girls={girls} who={['teacher', 'admin']} teacherName={teacher}/>
  </section>;
}
