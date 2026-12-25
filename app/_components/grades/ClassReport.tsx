'use client';
import {useEffect, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {fetchAll} from '../../../lib/fetch-all';
import {downloadXlsx} from '../../../lib/xlsx';
import {gradeError, sumMax, termLabel, totalOf, type GradeItem} from '../../../lib/grades';
import type {Theme} from '../../../lib/theme';
import {PrintHeader, Signatures, btnStyle, cardStyle, cellStyle, tableStyle} from '../PrincipalShell';
import type {YearTerm} from './TermPicker';

type Student = {id: string; full_name: string};
type Sheet = {subject_id: string; items: GradeItem[]};

/** كشف درجات الفصل: كل الطلاب في كل المواد المرصودة (المجموع لكل مادة). */
export function ClassReport({classId, className, subjects, when, theme: t, girls, school}: {
  classId: string; className: string; subjects: Map<string, string>; when: YearTerm; theme: Theme; girls: boolean; school?: string | null;
}) {
  const {year, term} = when;
  const [data, setData] = useState<{students: Student[]; sheets: Sheet[]; scores: Map<string, Record<string, number>>} | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let on = true;
    setData(null); setError('');
    (async () => {
      const db = supabase();
      const [st, sh] = await Promise.all([
        db.from('students').select('id,full_name').eq('class_id', classId).order('full_name'),
        db.from('grade_sheets').select('subject_id,items').eq('class_id', classId).eq('school_year', year).eq('term', term),
      ]);
      if (st.error || sh.error) throw new Error((st.error ?? sh.error)!.message);
      const students = (st.data ?? []) as Student[];
      const rows = students.length ? await fetchAll<{student_id: string; subject_id: string; assessment: string; score: number}>((a, b) => db.from('grades')
        .select('student_id,subject_id,assessment,score').eq('school_year', year).eq('term', term).in('student_id', students.map(s => s.id)).order('id').range(a, b)) : [];
      if (!on) return;
      const scores = new Map<string, Record<string, number>>();
      for (const r of rows) { const k = `${r.student_id}|${r.subject_id}`; scores.set(k, {...scores.get(k), [r.assessment]: Number(r.score)}); }
      const name = (s: Sheet) => subjects.get(s.subject_id) ?? '';
      setData({students, scores, sheets: ((sh.data ?? []) as Sheet[]).sort((a, b) => name(a).localeCompare(name(b), 'ar'))});
    })().catch(e => { if (on) setError(gradeError((e as Error).message, 'تعذر تحميل كشف الفصل. حاول مرة أخرى.')); });
    return () => { on = false; };
  }, [classId, year, term, subjects]);

  if (error) return <p role="alert" style={{color: '#a12222'}}>{error}</p>;
  if (!data) return <p>جارٍ التحميل...</p>;
  if (!data.sheets.length) return <p style={cardStyle}>لم تُرصد درجات لهذا الفصل في {termLabel(term)} بعد.</p>;

  const {students, sheets, scores} = data;
  const of = (sid: string, s: Sheet) => totalOf(s.items, scores.get(`${sid}|${s.subject_id}`));
  const word = girls ? 'الطالبة' : 'الطالب';
  const title = `كشف درجات ${className}`, sub = `${termLabel(term)} ${year}هـ`;
  const num: React.CSSProperties = {...cellStyle, textAlign: 'center'};
  const excel = () => downloadXlsx(`كشف-${className}-${year}-${term}.xlsx`.replace(/[\\/:*?"<>|]/g, '-'), [
    [school ?? ''], [title], [sub], [],
    ['م', `اسم ${word}`, ...sheets.map(s => `${subjects.get(s.subject_id) ?? ''} (${sumMax(s.items)})`)],
    ...students.map((st, i) => [i + 1, st.full_name, ...sheets.map(s => { const x = of(st.id, s); return x.count ? x.sum : ''; })]),
  ], 'الكشف', [6, 38, ...sheets.map(() => 18)]);

  return (
    <section style={cardStyle}>
      <PrintHeader school={school} title={title} subtitle={sub}/>
      <div className="no-print" style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10}}>
        <b style={{flex: 1, fontSize: 18}}>{title}</b>
        <button type="button" onClick={() => window.print()} style={btnStyle(t, true)}>طباعة</button>
        <button type="button" onClick={excel} style={btnStyle(t)}>تنزيل Excel</button>
      </div>
      <div className="grade-scroll" style={{overflowX: 'auto'}}>
        <style>{'@media print{.grade-scroll{overflow:visible!important}tr{break-inside:avoid}thead{display:table-header-group}section{break-inside:auto!important}}'}</style>
        <table style={tableStyle}>
          <thead><tr style={{background: t.soft}}><th style={num}>م</th><th style={cellStyle}>اسم {word}</th>{sheets.map(s => <th key={s.subject_id} style={num}>{subjects.get(s.subject_id)}<br/><small style={{fontWeight: 400}}>من {sumMax(s.items)}</small></th>)}</tr></thead>
          <tbody>{students.map((st, i) => <tr key={st.id}><td style={num}>{i + 1}</td><td style={cellStyle}>{st.full_name}</td>
            {sheets.map(s => { const x = of(st.id, s); return <td key={s.subject_id} style={{...num, color: x.complete ? undefined : '#b26a00'}}>{x.count ? `${x.sum}${x.complete ? '' : ' *'}` : '—'}</td>; })}</tr>)}</tbody>
        </table>
      </div>
      <small>علامة * تعني أن رصد المادة لم يكتمل {girls ? 'للطالبة' : 'للطالب'}.</small>
      <Signatures girls={girls} who={['deputy', 'admin']}/>
    </section>
  );
}
