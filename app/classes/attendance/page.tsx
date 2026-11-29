'use client';
import {Suspense, useEffect, useMemo, useState} from 'react';
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {useSchool} from '../../../lib/useSchool';
import {todayLocal, STATUS_LABEL} from '../../../lib/dates';
import {parentMessage, waLink} from '../../../lib/messages';

type Student = {id: string; full_name: string; guardian_phone: string | null};
type Status = 'present' | 'absent' | 'late' | 'excused';
const ORDER: Status[] = ['present', 'absent', 'late', 'excused'];
const COLOR: Record<Status, string> = {present: '#1d6f6b', absent: '#a12222', late: '#b26a00', excused: '#4a6072'};

// تسجيل الغياب اليومي: /classes/attendance?id=...
export default function AttendancePage() {
  return <Suspense fallback={null}><Attendance /></Suspense>;
}

function Attendance() {
  const id = useSearchParams().get('id') ?? '';
  const {ready, profile, theme: t} = useSchool();
  const [className, setClassName] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [day, setDay] = useState(todayLocal());
  const [marks, setMarks] = useState<Record<string, Status>>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ready || !id) return;
    (async () => {
      const db = supabase();
      const [c, s] = await Promise.all([
        db.from('classes').select('name').eq('id', id).single(),
        db.from('students').select('id,full_name,guardian_phone').eq('class_id', id).order('full_name'),
      ]);
      if (c.error || s.error) { setError('تعذر تحميل الفصل'); return; }
      setClassName(c.data.name); setStudents(s.data ?? []);
    })();
  }, [ready, id]);

  // عند تغيير اليوم أو الطلاب: نحمّل ما سُجل سابقًا، والبقية «حاضر» افتراضيًا.
  useEffect(() => {
    if (!students.length) return;
    (async () => {
      setMsg(''); setError('');
      const {data, error} = await supabase().from('attendance').select('student_id,status').eq('day', day).in('student_id', students.map(s => s.id));
      if (error) { setError('تعذر تحميل غياب هذا اليوم'); return; }
      const m: Record<string, Status> = {};
      for (const s of students) m[s.id] = 'present';
      for (const r of data ?? []) m[r.student_id] = r.status as Status;
      setMarks(m); setSaved((data ?? []).length > 0);
    })();
  }, [students, day]);

  const counts = useMemo(() => {
    const c: Record<Status, number> = {present: 0, absent: 0, late: 0, excused: 0};
    for (const s of students) c[marks[s.id] ?? 'present']++;
    return c;
  }, [students, marks]);

  async function save() {
    const {data: {user}} = await supabase().auth.getUser();
    const {data: p} = await supabase().from('profiles').select('school_id').eq('user_id', user?.id ?? '').single();
    if (!user || !p) { setError('تعذر التحقق من الحساب'); return; }
    setBusy(true); setError(''); setMsg('');
    const rows = students.map(s => ({school_id: p.school_id, student_id: s.id, day, status: marks[s.id] ?? 'present', recorded_by: user.id}));
    const {error} = await supabase().from('attendance').upsert(rows, {onConflict: 'student_id,day'});
    setBusy(false);
    if (error) { setError('تعذر حفظ الغياب. حاول مرة أخرى.'); return; }
    setSaved(true); setMsg(`تم حفظ غياب ${day}`);
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  return (
    <main style={{maxWidth: 620, margin: 'auto', padding: 20}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0}}>تسجيل الغياب</h1>
        <p style={{margin: '6px 0 0'}}>فصل: {className} — {students.length} طالب</p>
      </div>

      <div style={{display: 'flex', gap: 10, alignItems: 'center', margin: '14px 0'}}>
        <label htmlFor="day" style={{fontWeight: 700}}>التاريخ</label>
        <input id="day" type="date" value={day} max={todayLocal()} onChange={e => e.target.value && setDay(e.target.value)} style={{padding: 10, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16}}/>
        {saved && <span style={{color: '#1d6f6b', fontSize: 14}}>مسجَّل مسبقًا (يمكن تعديله)</span>}
      </div>

      <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12}}>
        {ORDER.map(s => <span key={s} style={{padding: '6px 12px', borderRadius: 999, background: t.soft, color: COLOR[s], fontWeight: 700}}>{STATUS_LABEL[s]}: {counts[s]}</span>)}
      </div>

      {students.length === 0 && !error && <p>لا يوجد طلاب في هذا الفصل بعد. أضفهم من صفحة الفصل.</p>}
      <div style={{display: 'grid', gap: 8}}>
        {students.map(s => (
          <div key={s.id} style={{background: 'white', borderRadius: 14, padding: '10px 14px'}}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8}}>
              <span style={{fontWeight: 700}}>{s.full_name}</span>
              {saved && ((marks[s.id] === 'absent') || (marks[s.id] === 'late')) && (
                <a target="_blank" rel="noopener noreferrer" style={{color: t.primary, fontWeight: 700, fontSize: 14}}
                  href={waLink(parentMessage(s.full_name, marks[s.id] as 'absent' | 'late', {school: profile?.schools?.name || 'المدرسة', girls: profile?.schools?.school_type === 'girls', day}), s.guardian_phone)}>رسالة لولي الأمر</a>
              )}
            </div>
            <div role="group" aria-label={`حالة ${s.full_name}`} style={{display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6}}>
              {ORDER.map(st => {
                const on = (marks[s.id] ?? 'present') === st;
                return <button key={st} type="button" aria-pressed={on} onClick={() => setMarks(m => ({...m, [s.id]: st}))}
                  style={{minHeight: 40, borderRadius: 10, border: `1.5px solid ${COLOR[st]}`, background: on ? COLOR[st] : 'white', color: on ? 'white' : COLOR[st], fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'}}>{STATUS_LABEL[st]}</button>;
              })}
            </div>
          </div>
        ))}
      </div>

      {students.length > 0 && <button type="button" disabled={busy} onClick={save} style={{width: '100%', height: 54, marginTop: 16, border: 0, borderRadius: 14, background: t.primary, color: 'white', fontFamily: 'inherit', fontSize: 17, fontWeight: 700}}>{busy ? 'جارٍ الحفظ' : 'حفظ الغياب'}</button>}
      {msg && <p role="status" style={{color: '#1d6f6b'}}>{msg}</p>}
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}

      <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 20}}>
        <Link href={`/classes/report?id=${id}`} style={{color: t.primary, fontWeight: 700}}>تقرير الغياب الشهري</Link>
        <Link href={`/classes/view?id=${id}`} style={{color: t.primary, fontWeight: 700}}>العودة إلى الفصل</Link>
      </div>
    </main>
  );
}
