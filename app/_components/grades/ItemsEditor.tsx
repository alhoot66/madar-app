'use client';
import {useState} from 'react';
import {parseScore, sumMax, type GradeItem} from '../../../lib/grades';
import type {Theme} from '../../../lib/theme';
import {btnStyle, cardStyle, inputStyle} from '../PrincipalShell';

type Props = {
  theme: Theme; items: GradeItem[]; busy: boolean; canCancel: boolean;
  /** عدد فصولي الأخرى في المادة نفسها، لتطبيق التوزيع عليها. */
  others: number;
  onSave: (items: GradeItem[], toOthers: boolean) => void; onCancel: () => void;
};

/** تعديل توزيع الدرجات: اسم كل بند ودرجته. */
export function ItemsEditor({theme: t, items, busy, canCancel, others, onSave, onCancel}: Props) {
  const [rows, setRows] = useState(() => items.map(i => ({key: i.key, name: i.name, max: String(i.max)})));
  const [toOthers, setToOthers] = useState(false);
  const parsed: GradeItem[] = rows.map(r => ({key: r.key, name: r.name.trim(), max: parseScore(r.max) ?? NaN}));
  const bad = parsed.some(r => !r.name || !(r.max >= 0.5 && r.max <= 100));
  const total = sumMax(parsed);
  const set = (i: number, patch: Partial<{name: string; max: string}>) => setRows(rs => rs.map((r, j) => j === i ? {...r, ...patch} : r));
  return (
    <section className="no-print" style={cardStyle}>
      <h2 style={{margin: '0 0 6px', fontSize: 18}}>توزيع الدرجات</h2>
      <p style={{margin: '0 0 12px', color: '#4a6072'}}>هذا توزيع مقترح. عدّل الأسماء والدرجات، أو أضف بندًا، ثم اضغط «حفظ التوزيع».</p>
      <div style={{display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 8}}>
        {rows.map((r, i) => (
          <div key={r.key} style={{display: 'flex', gap: 8, alignItems: 'center'}}>
            <input aria-label={`اسم البند ${i + 1}`} value={r.name} maxLength={60} onChange={e => set(i, {name: e.target.value})} style={{...inputStyle, flex: 1, width: 0, minWidth: 0}}/>
            <input aria-label={`درجة ${r.name || `البند ${i + 1}`}`} value={r.max} inputMode="decimal" onChange={e => set(i, {max: e.target.value})} style={{...inputStyle, width: 58, flex: 'none', textAlign: 'center', boxSizing: 'border-box'}}/>
            <button type="button" aria-label={`حذف ${r.name || 'البند'}`} disabled={rows.length === 1} onClick={() => setRows(rs => rs.filter((_, j) => j !== i))} style={{...btnStyle(t), color: '#a12222', borderColor: '#e3c5c5', flex: 'none'}}>حذف</button>
          </div>
        ))}
      </div>
      <p style={{fontWeight: 700, color: total === 100 ? t.primary : '#b26a00'}}>المجموع: {Number.isNaN(total) ? '—' : total}{total !== 100 && ' (المعتاد أن يكون 100)'}</p>
      {others > 0 && <label style={{display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12}}>
        <input type="checkbox" checked={toOthers} onChange={e => setToOthers(e.target.checked)}/>طبّق التوزيع نفسه على فصولي الأخرى في هذه المادة ({others})
      </label>}
      <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
        <button type="button" disabled={busy || bad} onClick={() => onSave(parsed, toOthers)} style={{...btnStyle(t, true), opacity: busy || bad ? .6 : 1}}>{busy ? 'جارٍ الحفظ' : 'حفظ التوزيع'}</button>
        <button type="button" disabled={rows.length >= 12} onClick={() => setRows(rs => [...rs, {key: `x${Date.now().toString(36)}`, name: '', max: ''}])} style={btnStyle(t)}>إضافة بند</button>
        {canCancel && <button type="button" onClick={onCancel} style={btnStyle(t)}>إلغاء</button>}
      </div>
    </section>
  );
}
