'use client';
import {analyse} from '../../../lib/grade-analysis';
import type {Theme} from '../../../lib/theme';
import {PrintHeader, Signatures, btnStyle, cardStyle, cellStyle, tableStyle} from '../PrincipalShell';

// التحليل لا يُطبع مع الكشف إلا إذا طلبه المعلم، ويخرج في ورقة وحده.
const CSS = `
.grade-analysis .ga-row{display:flex;flex-wrap:wrap;gap:18px;align-items:center}
@media print{
body:not([data-print]) .grade-analysis{display:none!important}
body[data-print=both] .grade-analysis{break-before:page}
body[data-print=analysis] main section:not(.grade-analysis){display:none!important}
.grade-analysis{margin:0!important;padding:0 1px!important}
.grade-analysis .ga-row{flex-wrap:nowrap}
}`;

/** الطباعة تبدأ داخل الضغطة نفسها (سفاري يمنع المؤجلة)، وتُزال العلامة عند أول لمسة بعدها لأن print() في الآيباد لا تنتظر. */
function print(mode: 'both' | 'analysis') {
  document.body.dataset.print = mode;
  window.print();
  const back = () => { removeEventListener('pointerdown', back, true); removeEventListener('keydown', back, true); delete document.body.dataset.print; };
  addEventListener('pointerdown', back, true); addEventListener('keydown', back, true);
}

const LOW = '#c2493f';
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
  let at = 0;
  return <section id="grade-analysis" className="grade-analysis" style={cardStyle}>
    <style>{CSS}</style>
    <PrintHeader school={school} title={`تحليل نتائج ${title}`} subtitle={sub}/>
    <div className="no-print" style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12}}>
      <b style={{flex: 1, minWidth: 160, fontSize: 18}}>تحليل النتائج</b>
      <button type="button" onClick={() => print('analysis')} style={btnStyle(t)}>طباعة التحليل</button>
      <button type="button" onClick={() => print('both')} style={btnStyle(t)}>طباعة الكشف مع التحليل</button>
    </div>
    {left > 0 && <p style={{margin: '0 0 12px', color: '#8a5200'}}>التحليل لمن اكتملت درجاتهم فقط: {a.count} من {students}.</p>}
    <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))', gap: 10, marginBottom: 16}}>
      {tiles.map(([label, value, note]) => <div key={label} style={{border: '1px solid #d9e4ea', borderRadius: 12, padding: '10px 12px', textAlign: 'center'}}>
        <span style={{fontSize: 13, color: '#4a6072'}}>{label}</span><br/><b style={{fontSize: 26}}>{value}</b><br/><small style={{color: '#4a6072'}}>{note}</small></div>)}
    </div>
    <div className="ga-row">
      <div style={{flex: '2 1 380px', minWidth: 0}}>
        <table style={tableStyle}>
          <thead><tr style={{background: t.soft}}><th style={cellStyle}>التصنيف</th><th style={num}>من درجة</th><th style={num}>العدد</th><th style={num}>النسبة</th><th style={{...cellStyle, width: '32%'}}>{girls ? 'الطالبات' : 'الطلاب'} في كل تصنيف</th></tr></thead>
          <tbody>{a.categories.map((c, i) => {
            const w = c.count / top * 100;
            return <tr key={c.name}><td style={{...cellStyle, verticalAlign: 'middle'}}>{c.name}</td><td style={num}>{i < a.categories.length - 1 ? c.from : `أقل من ${a.categories[i - 1].from}`}</td><td style={num}><b>{c.count}</b></td><td style={num}>{c.percent}%</td>
              <td style={{...cellStyle, verticalAlign: 'middle'}}><svg width="100%" height="16" aria-hidden style={{display: 'block'}}>{c.count > 0 && <rect x={`${100 - w}%`} width={`${w + 10}%`} height="16" rx="4" fill={i === a.categories.length - 1 ? LOW : t.primary}/>}</svg></td></tr>;
          })}</tbody>
        </table>
      </div>
      <figure style={{flex: '1 1 220px', margin: 0, textAlign: 'center'}}>
        <figcaption style={{fontWeight: 700, marginBottom: 8}}>توزيع التقديرات</figcaption>
        <svg viewBox="0 0 120 120" width="170" role="img" aria-label={a.groups.map(g => `${g.name} ${g.percent}%`).join('، ')}>
          {a.groups.map((g, i) => {
            const share = g.count / a.count * 100, start = at; at += share;
            return g.count > 0 && <circle key={g.name} cx="60" cy="60" r="46" fill="none" stroke={shades[i]} strokeWidth="22" pathLength={100} strokeDasharray={share > 99.9 ? undefined : `${share - .7} ${100 - share + .7}`} strokeDashoffset={-start} transform="rotate(-90 60 60)"><title>{`${g.name}: ${g.count} (${g.percent}%)`}</title></circle>;
          })}
          <text x="60" y="60" textAnchor="middle" fontSize="20" fontWeight="700" fill="#1d2b36">{a.count}</text>
          <text x="60" y="74" textAnchor="middle" fontSize="10" fill="#4a6072">{girls ? 'طالبة' : 'طالب'}</text>
        </svg>
        <div style={{display: 'inline-grid', gridTemplateColumns: 'auto auto auto', gap: '4px 10px', textAlign: 'start', fontSize: 14, marginTop: 8}}>
          {a.groups.map((g, i) => <div key={g.name} style={{display: 'contents'}}><span style={{display: 'flex', alignItems: 'center', gap: 6}}><svg width="12" height="12" aria-hidden><rect width="12" height="12" rx="3" fill={shades[i]}/></svg>{g.name}</span><b>{g.count}</b><span>{g.percent}%</span></div>)}
        </div>
      </figure>
    </div>
    <Signatures girls={girls} who={['teacher', 'admin']} teacherName={teacher}/>
  </section>;
}
