'use client';
import {useCallback, useEffect, useRef, useState} from 'react';
import {supabase} from '../../lib/supabase';
import type {Theme} from '../../lib/theme';

type Student = {id: string; full_name: string};
type Row = {id: string; student_id: string; category: 'positive' | 'negative'; points: number; notes: string | null; created_at: string; recorded_by: string};
type Props = {t: Theme; schoolId: string; me: string; canManage: boolean; students: Student[]};

/** تسجيل سلوك طلاب فصل وعرض آخر الملاحظات. مشترك بين صفحة السلوك و«الإدارة الصفية». */
export function ClassBehavior({t, schoolId, me, canManage, students}: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [category, setCategory] = useState<'positive' | 'negative'>('positive');
  const [points, setPoints] = useState('1');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const key = students.map(s => s.id).join();
  const load = useCallback(async () => {
    if (!key) return;
    const {data, error: e} = await supabase().from('behavior').select('id,student_id,category,points,notes,created_at,recorded_by').in('student_id', key.split(',')).order('created_at', {ascending: false}).limit(50);
    if (!alive.current) return;
    if (e) setError('تعذر تحميل الملاحظات السابقة'); else { setRows((data ?? []) as Row[]); setLoaded(true); }
  }, [key]);
  useEffect(() => { load(); }, [load]);

  const nameOf = (sid: string) => students.find(s => s.id === sid)?.full_name ?? '';

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const pts = Number(points);
    if (!studentId || !(pts > 0) || pts > 100 ) { setError('اختر الطالب واكتب عدد نقاط صحيحًا (1 إلى 100)'); return; }
    setBusy(true); setError(''); setMsg('');
    const {error} = await supabase().from('behavior').insert({school_id: schoolId, student_id: studentId, category, points: pts, notes: notes.trim() || null, recorded_by: me});
    setBusy(false);
    if (error) { setError('تعذر حفظ الملاحظة. حاول مرة أخرى.'); return; }
    setMsg('تم الحفظ'); setNotes(''); load();
  }

  async function remove(r: Row) {
    if (!confirm('حذف هذه الملاحظة؟')) return;
    const {error} = await supabase().from('behavior').delete().eq('id', r.id);
    if (error) setError('تعذر الحذف'); else load();
  }

  const field: React.CSSProperties = {padding: 12, borderRadius: 12, border: '1.5px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16};
  return (
    <>
      <form onSubmit={add} style={{display: 'grid', gap: 10, marginTop: 16}}>
        <select aria-label="الطالب" required value={studentId} onChange={e => setStudentId(e.target.value)} style={field}>
          <option value="">اختر الطالب</option>
          {students.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
        </select>
        <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8}}>
          {(['positive', 'negative'] as const).map(c => (
            <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}
              style={{minHeight: 44, borderRadius: 12, border: `1.5px solid ${c === 'positive' ? '#1d6f6b' : '#a12222'}`, background: category === c ? (c === 'positive' ? '#1d6f6b' : '#a12222') : 'white', color: category === c ? 'white' : (c === 'positive' ? '#1d6f6b' : '#a12222'), fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'}}>
              {c === 'positive' ? 'سلوك إيجابي' : 'سلوك سلبي'}
            </button>
          ))}
        </div>
        <input aria-label="عدد النقاط" type="number" min={1} max={100} value={points} onChange={e => setPoints(e.target.value)} style={field}/>
        <textarea aria-label="ملاحظة" value={notes} onChange={e => setNotes(e.target.value)} rows={3} placeholder="ملاحظة (اختياري)" style={field}/>
        <button disabled={busy} style={{height: 52, border: 0, borderRadius: 14, background: t.primary, color: 'white', fontFamily: 'inherit', fontSize: 17, fontWeight: 700}}>{busy ? 'جارٍ الحفظ' : 'حفظ'}</button>
      </form>
      {msg && <p role="status" style={{color: '#1d6f6b'}}>{msg}</p>}
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}

      <h2 style={{color: t.primary, marginTop: 24}}>آخر الملاحظات</h2>
      {!loaded && !error && key && <p role="status">جارٍ التحميل...</p>}
      {loaded && rows.length === 0 && <p>لا توجد ملاحظات بعد.</p>}
      <div style={{display: 'grid', gap: 8}}>
        {rows.map(r => (
          <div key={r.id} style={{background: 'white', borderRadius: 14, padding: '10px 14px', borderInlineStart: `5px solid ${r.category === 'positive' ? '#1d6f6b' : '#a12222'}`}}>
            <div style={{display: 'flex', justifyContent: 'space-between', gap: 8}}>
              <b>{nameOf(r.student_id)}</b>
              <span style={{color: r.category === 'positive' ? '#1d6f6b' : '#a12222', fontWeight: 700}}>{r.category === 'positive' ? '+' : '−'}{r.points}</span>
            </div>
            {r.notes && <p style={{margin: '6px 0 0'}}>{r.notes}</p>}
            <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 13, color: '#4a6072'}}>
              <span>{new Date(r.created_at).toLocaleDateString('ar-SA')}</span>
              {(canManage || r.recorded_by === me) && <button type="button" onClick={() => remove(r)} style={{background: 'none', border: 0, color: '#a12222', fontFamily: 'inherit', cursor: 'pointer'}}>حذف</button>}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
