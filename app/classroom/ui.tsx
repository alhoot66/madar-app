import type {CSSProperties} from 'react';
import type {Room, Student} from '../../lib/classroom';
import type {Theme} from '../../lib/theme';

export const MUTED = '#4a6072';
export const RED = '#a12222';

export const card = (t: Theme): CSSProperties => ({background: 'white', borderRadius: 16, padding: 14, border: `1.5px solid ${t.accent}`, marginTop: 14});
export const mainBtn = (t: Theme, off = false): CSSProperties => ({width: '100%', minHeight: 54, border: 0, borderRadius: 14, background: t.primary, color: 'white', fontFamily: 'inherit', fontSize: 18, fontWeight: 700, cursor: 'pointer', opacity: off ? .5 : 1});
export const lightBtn = (t: Theme, on = false): CSSProperties => ({minHeight: 44, padding: '0 14px', borderRadius: 12, border: `1.5px solid ${on ? t.primary : '#d5dee7'}`, background: on ? t.primary : 'white', color: on ? 'white' : t.primary, fontFamily: 'inherit', fontSize: 15, fontWeight: 700, cursor: 'pointer'});

/** ما تحتاجه كل أداة عن الفصل المفتوح. */
export type Tools = {
  t: Theme;
  girls: boolean;
  room: Room;
  /** مفتاح الحفظ على الجهاز، خاص بالمعلم والفصل. */
  store: string;
  short: Map<string, string>;
  today: (studentId: string) => number;
  total: (studentId: string) => number;
  addPoint: (studentId: string) => void;
  undoPoint: (studentId: string) => void;
  open: (student: Student) => void;
  /** احتفال بملء الشاشة بعبارة وأسماء. */
  celebrate: (title: string, names: string[]) => void;
};

export function Stepper({t, label, value, min, max, onChange}: {t: Theme; label: string; value: number; min: number; max: number; onChange: (n: number) => void}) {
  const b: CSSProperties = {...lightBtn(t), width: 44, padding: 0, fontSize: 22};
  return (
    <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
      <span style={{fontWeight: 700}}>{label}</span>
      <button type="button" aria-label={`${label}: إنقاص`} disabled={value <= min} onClick={() => onChange(value - 1)} style={{...b, opacity: value <= min ? .4 : 1}}>−</button>
      <b style={{minWidth: 26, textAlign: 'center', fontSize: 18}}>{value}</b>
      <button type="button" aria-label={`${label}: زيادة`} disabled={value >= max} onClick={() => onChange(value + 1)} style={{...b, opacity: value >= max ? .4 : 1}}>+</button>
    </div>
  );
}
