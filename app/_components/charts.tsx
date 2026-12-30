// رسوم التحليل: دائري وأعمدة. SVG حتى تُطبع الألوان دون إعداد «رسومات الخلفية».
export type Part = {name: string; count: number; percent: number; color: string};

/** رسم دائري، ومفتاحه بجانب كل جزء العدد والنسبة. */
export function Donut({title, parts, center, unit}: {title: string; parts: Part[]; center: string | number; unit: string}) {
  const total = parts.reduce((n, p) => n + p.count, 0);
  let at = 0;
  return <figure style={{flex: '1 1 220px', margin: 0, textAlign: 'center'}}>
    <figcaption style={{fontWeight: 700, marginBottom: 8}}>{title}</figcaption>
    <svg viewBox="0 0 120 120" width="170" role="img" aria-label={parts.map(p => `${p.name} ${p.percent}%`).join('، ')}>
      {parts.map(p => {
        const share = p.count / total * 100, start = at; at += share;
        const seen = Math.max(share - .7, .4);
        return p.count > 0 && <circle key={p.name} cx="60" cy="60" r="46" fill="none" stroke={p.color} strokeWidth="22" pathLength={100} strokeDasharray={share > 99.9 ? undefined : `${seen} ${100 - seen}`} strokeDashoffset={-start} transform="rotate(-90 60 60)"><title>{`${p.name}: ${p.count} (${p.percent}%)`}</title></circle>;
      })}
      <text x="60" y="60" textAnchor="middle" fontSize={String(center).length > 4 ? 15 : 20} fontWeight="700" fill="#1d2b36">{center}</text>
      <text x="60" y="74" textAnchor="middle" fontSize="10" fill="#4a6072">{unit}</text>
    </svg><br/>
    <div style={{display: 'inline-grid', gridTemplateColumns: 'auto auto auto', gap: '4px 10px', textAlign: 'start', fontSize: 14, marginTop: 8}}>
      {parts.map(p => <div key={p.name} style={{display: 'contents'}}><span style={{display: 'flex', alignItems: 'center', gap: 6}}><svg width="12" height="12" aria-hidden><rect width="12" height="12" rx="3" fill={p.color}/></svg>{p.name}</span><b>{p.count}</b><span>{p.percent}%</span></div>)}
    </div>
  </figure>;
}

export type Column = {key: string; name: string; /** null = لا بيانات */ value: number | null; label: string; note?: string; color: string};

/** أعمدة تبدأ من الصفر، والقيمة فوق كل عمود واسمه تحته. تُمرَّر أفقيًا في الجوال. */
export function Columns({title, columns, max, height = 150}: {title: string; columns: Column[]; max: number; height?: number}) {
  return <figure style={{flex: `2 1 ${Math.max(380, columns.length * 58)}px`, minWidth: 0, margin: 0}}>
    <figcaption style={{fontWeight: 700, marginBottom: 8, textAlign: 'center'}}>{title}</figcaption>
    <div className="chart-scroll" style={{overflowX: 'auto'}}>
      <div style={{display: 'grid', gridTemplateColumns: `repeat(${columns.length},minmax(var(--col-min,58px),1fr))`, minWidth: 'min-content'}}>
        {columns.map(c => {
          const h = c.value ? Math.max(3, c.value / max * height) : 0;
          return <div key={c.key} style={{textAlign: 'center', fontSize: 12, lineHeight: 1.35}} title={`${c.name}: ${c.label}`}>
            <div style={{height: height + 22, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', borderBottom: '1.5px solid #8a99a8'}}>
              <b style={{fontSize: 13, color: c.value == null ? '#8a5200' : undefined}}>{c.label}</b>
              {h > 0 && <svg width="34" height={h} aria-hidden style={{display: 'block'}}><rect width="34" height={h + 6} rx="4" fill={c.color}/></svg>}
            </div>
            <div style={{padding: '5px 3px 0'}}>{c.name}{c.note && <><br/><span style={{color: '#4a6072', fontSize: 11}}>{c.note}</span></>}</div>
          </div>;
        })}
      </div>
    </div>
  </figure>;
}
