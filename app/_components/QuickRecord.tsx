'use client';
import {useEffect, useMemo, useState} from 'react';
import {supabase} from '../../lib/supabase';
import {fetchAll} from '../../lib/fetch-all';
import {todayLocal} from '../../lib/dates';

// «رصد السلوك والمواظبة» كما صممه المستخدم (2026-12-20): اسم الطالب، الصف/الفصل، نوع الحالة، حفظ الرصد.
// يحفظ في سجل الغياب اليومي لليوم الحالي. «انصراف مبكر» يُحفظ «بعذر» وسببه «انصراف مبكر».
type Klass = {id: string; name: string};
type Student = {id: string; full_name: string; class_id: string};
const STATUSES = [
  {label: 'حضور', status: 'present', reason: null},
  {label: 'غياب', status: 'absent', reason: null},
  {label: 'تأخر', status: 'late', reason: null},
  {label: 'انصراف مبكر', status: 'excused', reason: 'انصراف مبكر'},
] as const;

const field: React.CSSProperties = {width: '100%', boxSizing: 'border-box', padding: 10, border: '1px solid #cbd5e1', borderRadius: 6, fontFamily: 'inherit', fontSize: 15, background: 'white'};
const lbl: React.CSSProperties = {display: 'block', fontSize: 13, marginBottom: 6, fontWeight: 700};

export function QuickRecord({schoolId, girls}: {schoolId: string; girls: boolean}) {
  const [classes, setClasses] = useState<Klass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [classId, setClassId] = useState('');
  const [picked, setPicked] = useState(false); // اختار المستخدم الفصل بنفسه، لا البرنامج من اسم الطالب
  const [name, setName] = useState('');
  const [kind, setKind] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const word = girls ? 'الطالبة' : 'الطالب';

  useEffect(() => {
    (async () => {
      const db = supabase();
      const c = await db.from('classes').select('id,name').order('name');
      setClasses(c.data ?? []);
      setStudents(await fetchAll<Student>((a, b) => db.from('students').select('id,full_name,class_id').order('full_name').range(a, b)).catch(() => []));
    })();
  }, []);

  const list = useMemo(() => students.filter(s => !classId || s.class_id === classId), [students, classId]);
  const match = list.find(s => s.full_name === name.trim());

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(''); setError('');
    if (!match) { setError(`اختر ${word} من القائمة`); return; }
    setBusy(true);
    const {data: {session}} = await supabase().auth.getSession();
    const st = STATUSES[kind];
    const {error} = await supabase().from('attendance').upsert({school_id: schoolId, student_id: match.id, day: todayLocal(), status: st.status, reason: st.reason, recorded_by: session?.user.id}, {onConflict: 'student_id,day'});
    setBusy(false);
    if (error) { setError('تعذر الحفظ. حاول مرة أخرى.'); return; }
    setMsg(`حُفظ: ${match.full_name} — ${st.label}`);
    setName(''); if (!picked) setClassId('');
  }

  return (
    <form onSubmit={save} style={{background: 'white', padding: 25, borderRadius: 12, boxShadow: '0 2px 10px rgba(0,0,0,0.06)', marginTop: 16}}>
      <h2 style={{margin: '0 0 16px', fontSize: 19, color: 'var(--d-side)', borderBottom: '1px solid #e2e8f0', paddingBottom: 12}}>رصد السلوك والمواظبة</h2>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 15, marginBottom: 20}}>
        <div>
          <label htmlFor="qr-name" style={lbl}>اسم {word}</label>
          <input id="qr-name" list="qr-students" value={name} onChange={e => { setName(e.target.value); const s = students.find(x => x.full_name === e.target.value); if (!picked) setClassId(s?.class_id ?? ''); }} placeholder={`أدخل اسم ${word}`} style={field}/>
          <datalist id="qr-students">{list.map(s => <option key={s.id} value={s.full_name}/>)}</datalist>
        </div>
        <div>
          <label htmlFor="qr-class" style={lbl}>الصف / الفصل</label>
          <select id="qr-class" value={classId} onChange={e => { setClassId(e.target.value); setPicked(!!e.target.value); }} style={field}>
            <option value="">كل الفصول</option>
            {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="qr-kind" style={lbl}>نوع الحالة</label>
          <select id="qr-kind" value={kind} onChange={e => setKind(Number(e.target.value))} style={field}>
            {STATUSES.map((s, i) => <option key={s.label} value={i}>{s.label}</option>)}
          </select>
        </div>
      </div>
      <button type="submit" disabled={busy} style={{background: 'var(--d-main)', color: 'white', border: 'none', padding: '10px 18px', borderRadius: 6, cursor: 'pointer', fontSize: 14, fontFamily: 'inherit', fontWeight: 700}}>{busy ? 'جارٍ الحفظ' : 'حفظ الرصد'}</button>
      {msg && <span role="status" style={{color: '#166534', fontWeight: 700, marginRight: 12}}>{msg}</span>}
      {error && <span role="alert" style={{color: '#b91c1c', marginRight: 12}}>{error}</span>}
    </form>
  );
}
