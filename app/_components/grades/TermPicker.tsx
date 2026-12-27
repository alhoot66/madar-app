'use client';
import {TERMS, currentYearTerm} from '../../../lib/grades';
import {inputStyle} from '../PrincipalShell';

export type YearTerm = {year: number; term: number};

/** اختيار العام (الحالي أو السابق) والفصل الدراسي. */
export function TermPicker({value, onChange}: {value: YearTerm; onChange: (v: YearTerm) => void}) {
  const now = currentYearTerm().year;
  const years = [...new Set([now, now - 1, value.year])];
  return <>
    <label>العام الدراسي<br/><select value={value.year} onChange={e => onChange({...value, year: Number(e.target.value)})} style={inputStyle}>{years.map(y => <option key={y} value={y}>{y}هـ</option>)}</select></label>
    <label>الفصل الدراسي<br/><select value={value.term} onChange={e => onChange({...value, term: Number(e.target.value)})} style={inputStyle}>{TERMS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}</select></label>
  </>;
}
