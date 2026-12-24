'use client';
import {useEffect, useMemo, useState} from 'react';
import {supabase} from '../../lib/supabase';
import {PERIODS, WEEKDAYS} from '../../lib/schedule';
import {classCodes} from '../../lib/class-code';

type Props = {
  teachers: {user_id: string; full_name: string}[];
  classes: {id: string; name: string; stage?: string | null}[];
  /** معلم|يوم|حصة -> الفصول */
  teacherAt: Map<string, string[]>;
  schoolId: string;
  school?: string | null;
  girls: boolean;
};

const line = '1px solid #555', thick = '2px solid #222';

/** الجدول العام: كل المعلمين في ورقة A4 واحدة بالعرض (صف لكل معلم، و5 أيام × 7 حصص). */
export function GeneralTimetable({teachers, classes, teacherAt, schoolId, school, girls}: Props) {
  const [eduOffice, setEduOffice] = useState<string | null>(null);
  useEffect(() => {
    supabase().from('schools').select('edu_office').eq('id', schoolId).maybeSingle()
      .then(({data}) => setEduOffice((data as {edu_office?: string | null} | null)?.edu_office ?? null));
  }, [schoolId]);
  const codes = useMemo(() => classCodes(classes), [classes]);

  const load = new Map<string, number>();
  for (const [k, v] of teacherAt) { const id = k.split('|')[0]; load.set(id, (load.get(id) ?? 0) + v.length); }
  const rows = teachers.filter(x => load.has(x.user_id));
  const used = new Set([...teacherAt.values()].flat());
  const legend = classes.filter(c => used.has(c.id) && codes.get(c.id) !== c.name);
  const codeSize = [...used].some(id => (codes.get(id) ?? '').length > 3) ? 9 : 10.5;
  // يصغر ارتفاع الصف كلما زاد عدد المعلمين حتى يبقى الجدول في ورقة واحدة
  const rowH = Math.max(4, Math.min(8, 138 / Math.max(rows.length, 1)));

  if (rows.length === 0) return <p style={{margin: '10px 6px', color: '#4a6072'}}>لا توجد حصص في الجدول بعد. أنشئ الجدول أولًا.</p>;

  const cell: React.CSSProperties = {border: line, padding: 0, textAlign: 'center', overflow: 'hidden', whiteSpace: 'nowrap', lineHeight: 1.1};
  const head: React.CSSProperties = {...cell, background: '#e9eef2', fontWeight: 800};
  const dayEdge = (i: number): React.CSSProperties => i === 0 ? {borderInlineStart: thick} : {};
  return (
    <div style={{overflowX: 'auto'}}>
      <div className="general-sheet" style={{minWidth: 950, color: 'black', background: 'white', fontSize: 11}}>
        <style>{`@media print { @page { size: A4 landscape; margin: 7mm } .admin-frame { background: white !important } .general-sheet { min-width: 0 !important } .general-sheet tr { break-inside: avoid } section:has(.general-sheet) { margin: 0 !important; padding: 0 !important; box-shadow: none !important; border-radius: 0 !important } }`}</style>
        <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', alignItems: 'center', marginBottom: 6, lineHeight: 1.5}}>
          <div>وزارة التعليم<br/>{eduOffice ? `إدارة التعليم بـ${eduOffice}` : 'إدارة التعليم بـ.............'}<br/>{school ?? ''}</div>
          <h2 style={{margin: 0, fontSize: 18, textAlign: 'center'}}>الجدول العام للحصص</h2>
          <div/>
        </div>
        <table style={{width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', border: thick}}>
          <colgroup><col style={{width: '2.5%'}}/><col style={{width: '15.5%'}}/><col style={{width: '3.5%'}}/>{WEEKDAYS.flatMap(d => PERIODS.map(p => <col key={`${d}${p.n}`}/>))}</colgroup>
          <thead>
            <tr style={{height: '5mm'}}>
              <th rowSpan={2} style={head}>م</th><th rowSpan={2} style={head}>{girls ? 'المعلمة' : 'المعلم'}</th><th rowSpan={2} style={{...head, fontSize: 9}}>نصاب</th>
              {WEEKDAYS.map(d => <th key={d} colSpan={PERIODS.length} style={{...head, borderInlineStart: thick}}>{d}</th>)}
            </tr>
            <tr style={{height: '4.5mm'}}>{WEEKDAYS.map(d => PERIODS.map((p, i) => <th key={`${d}${p.n}`} style={{...head, ...dayEdge(i)}}>{p.n}</th>))}</tr>
          </thead>
          <tbody>
            {rows.map((x, n) => (
              <tr key={x.user_id} style={{height: `${rowH}mm`, background: n % 2 ? '#f4f6f8' : 'white'}}>
                <td style={cell}>{n + 1}</td>
                <th scope="row" title={x.full_name} style={{...cell, textAlign: 'start', padding: '0 4px', textOverflow: 'ellipsis', fontSize: 10.5}}>{x.full_name}</th>
                <td style={cell}>{load.get(x.user_id)}</td>
                {WEEKDAYS.map((d, di) => PERIODS.map((p, i) => {
                  const ids = teacherAt.get(`${x.user_id}|${di}|${p.n}`) ?? [];
                  const text = ids.map(id => codes.get(id) ?? '؟').join(' + ');
                  return <td key={`${d}${p.n}`} title={text} style={{...cell, ...dayEdge(i), fontWeight: 700, fontSize: text.length > 5 ? 7 : codeSize, whiteSpace: text.length > 5 ? 'normal' : 'nowrap', ...(ids.length > 1 ? {background: '#fde2e2', color: '#a12222'} : {})}}>{text}</td>;
                }))}
              </tr>
            ))}
          </tbody>
        </table>
        {legend.length > 0 && <div style={{marginTop: 5, fontSize: 10, lineHeight: 1.5}}><b>رموز الفصول: </b>{legend.map((c, i) => <span key={c.id} style={{display: 'inline-block', marginInlineEnd: 10}}><b>{codes.get(c.id)}</b> = {c.name}{i < legend.length - 1 ? '،' : ''}</span>)}</div>}
        <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 6, padding: '0 60px', textAlign: 'center', breakInside: 'avoid'}}>
          <div><b>{girls ? 'وكيلة المدرسة' : 'وكيل المدرسة'}</b><br/>..............................</div>
          <div><b>{girls ? 'مديرة المدرسة' : 'مدير المدرسة'}</b><br/>..............................</div>
        </div>
      </div>
    </div>
  );
}
