'use client';
import {useEffect, useMemo, useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {supabase} from '../../../lib/supabase';
import {useSchool} from '../../../lib/useSchool';
import {isSchoolManager} from '../../../lib/roles';
import {currentUserId} from '../../../lib/session';
import {savePeriods} from '../../../lib/attendance';
import {todayLocal, STATUS_LABEL} from '../../../lib/dates';
import {schoolWeekday, WEEKDAYS} from '../../../lib/schedule';
import {periodName} from '../../../lib/bell';
import {fetchAll} from '../../../lib/fetch-all';
import {sortGrades} from '../../../lib/exams';
import {IS_TEACHER_APP} from '../../../lib/variant';
import {WrongApp} from '../../_components/WrongApp';

type Cls = {id: string; name: string; stage: string | null};
type Student = {id: string; full_name: string};
type Slot = {period: number; teacher_id: string; subject_id: string | null};
type Mark = 'present' | 'absent' | 'late' | 'excused';

/** رصد غياب حصة من الجدول المعتمد: المرحلة، الفصل، الحصة، ثم الكل حاضر أو غياب طلاب محددين. */
export default function PeriodAttendancePage() {
  const router = useRouter();
  const {ready, profile, theme: t} = useSchool();
  const manager = isSchoolManager(profile?.role, profile?.schools?.solo);
  const girls = profile?.schools?.school_type === 'girls';
  const [classes, setClasses] = useState<Cls[]>([]);
  const [stage, setStage] = useState('');
  const [classId, setClassId] = useState('');
  const [day, setDay] = useState(todayLocal());
  const [slots, setSlots] = useState<Slot[]>([]);
  const [period, setPeriod] = useState<number | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [recorded, setRecorded] = useState<Set<number>>(new Set());
  const [office, setOffice] = useState<Record<string, string>>({});
  const [subjects, setSubjects] = useState<Map<string, string>>(new Map());
  const [teachers, setTeachers] = useState<Map<string, string>>(new Map());
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (ready && !manager) router.replace('/teacher'); }, [ready, manager, router]);

  useEffect(() => {
    if (!ready || !manager || !profile) return;
    (async () => {
      const db = supabase();
      const [c, s, p] = await Promise.all([
        db.from('classes').select('id,name,stage').eq('school_id', profile.school_id).order('stage').order('name'),
        db.from('subjects').select('id,name'),
        db.from('profiles').select('user_id,full_name').eq('school_id', profile.school_id),
      ]);
      if (c.error) { setError('تعذر تحميل الفصول'); return; }
      setClasses((c.data ?? []) as Cls[]);
      setSubjects(new Map((s.data ?? []).map(x => [x.id, x.name])));
      setTeachers(new Map((p.data ?? []).map(x => [x.user_id, x.full_name])));
    })();
  }, [ready, manager, profile]);

  const stages = useMemo(() => sortGrades(classes.map(c => c.stage || 'بدون مرحلة')), [classes]);
  const stageClasses = classes.filter(c => (c.stage || 'بدون مرحلة') === stage);

  useEffect(() => {
    if (!classId) { setSlots([]); setStudents([]); setPeriod(null); return; }
    const weekday = schoolWeekday(new Date(`${day}T12:00:00`));
    (async () => {
      const db = supabase();
      const [st, tt] = await Promise.all([
        db.from('students').select('id,full_name').eq('class_id', classId).order('full_name'),
        weekday === null
          ? Promise.resolve({data: [] as Slot[], error: null})
          : db.from('timetable').select('period,teacher_id,subject_id').eq('class_id', classId).eq('weekday', weekday).order('period'),
      ]);
      if (st.error || tt.error) { setError('تعذر تحميل الفصل أو الجدول المعتمد'); return; }
      const list = (st.data ?? []) as Student[];
      setStudents(list);
      setSlots((tt.data ?? []) as Slot[]);
      setPeriod(null);
      setMarks({});
      setMsg('');
      if (!list.length) { setRecorded(new Set()); return; }
      const rows = await fetchAll<{period: number}>((from, to) =>
        db.from('period_attendance').select('period').eq('day', day).in('student_id', list.map(s => s.id)).range(from, to)).catch(() => []);
      setRecorded(new Set(rows.map(r => r.period)));
    })();
  }, [classId, day]);

  async function openPeriod(n: number) {
    setPeriod(n); setError(''); setMsg('');
    const db = supabase();
    const ids = students.map(s => s.id);
    const [p, daily] = await Promise.all([
      db.from('period_attendance').select('student_id,status').eq('day', day).eq('period', n).in('student_id', ids),
      db.from('attendance').select('student_id,status,reason').eq('day', day).in('student_id', ids),
    ]);
    if (p.error) { setError(/period_attendance/.test(p.error.message) ? 'شغّل ملف 031_period_attendance.sql في Supabase.' : 'تعذر تحميل غياب هذه الحصة'); return; }
    const next: Record<string, Mark> = {};
    for (const s of students) next[s.id] = 'present';
    for (const r of p.data ?? []) next[r.student_id] = r.status as Mark;
    setMarks(next);
    const saved = new Map((p.data ?? []).map(r => [r.student_id, r.status]));
    setOffice(Object.fromEntries((daily.data ?? [])
      .filter(r => r.reason || (saved.size > 0 && r.status !== (saved.get(r.student_id) ?? 'present')))
      .map(r => [r.student_id, r.reason || STATUS_LABEL[r.status] || r.status])));
  }

  function markAllPresent() {
    setMarks(Object.fromEntries(students.map(s => [s.id, 'present' as Mark])));
  }
  function toggleAbsent(id: string) {
    setMarks(m => ({...m, [id]: m[id] === 'absent' ? 'present' : 'absent'}));
  }

  async function save() {
    if (period == null || !profile) return;
    const userId = await currentUserId(supabase());
    if (!userId) { setError('انتهت جلسة الدخول'); return; }
    setBusy(true); setError(''); setMsg('');
    const rows = students.map(s => ({school_id: profile.school_id, student_id: s.id, day, period, status: marks[s.id] ?? 'present', recorded_by: userId}));
    const {error: e} = await savePeriods(supabase(), rows);
    setBusy(false);
    if (e) { setError('تعذر حفظ الغياب. حاول مرة أخرى.'); return; }
    setRecorded(prev => new Set(prev).add(period));
    setMsg(`حُفظت ${periodName(period)}. يمكن تصحيحها بإعادة الحفظ.`);
    await openPeriod(period);
  }

  if (!ready || !manager) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  if (IS_TEACHER_APP) return <WrongApp/>;
  const weekday = schoolWeekday(new Date(`${day}T12:00:00`));
  const slot = slots.find(s => s.period === period);
  const field: React.CSSProperties = {minHeight: 44, padding: '8px 10px', borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16, width: '100%', boxSizing: 'border-box'};

  return (
    <main style={{maxWidth: 760, margin: 'auto', padding: 16}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 22, padding: '18px 20px'}}>
        <h1 style={{margin: 0, fontSize: 24}}>رصد الغياب من الجدول</h1>
        <p style={{margin: '6px 0 0'}}>اختر المرحلة والفصل، ثم الحصة من الجدول المعتمد.</p>
      </div>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      {msg && <p role="status" style={{color: '#1d6f6b', fontWeight: 700}}>{msg}</p>}

      <div style={{display: 'grid', gap: 10, marginTop: 14}}>
        <label>التاريخ<input type="date" value={day} onChange={e => setDay(e.target.value)} style={field}/></label>
        <label>المرحلة
          <select value={stage} onChange={e => { setStage(e.target.value); setClassId(''); }} style={field}>
            <option value="">اختر المرحلة</option>
            {stages.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        {stage && <label>الفصل
          <select value={classId} onChange={e => setClassId(e.target.value)} style={field}>
            <option value="">اختر الفصل</option>
            {stageClasses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>}
      </div>

      {classId && weekday === null && <p>اليوم إجازة. اختر يومًا دراسيًا.</p>}
      {classId && weekday !== null && (
        <section style={{marginTop: 16}}>
          <b>{WEEKDAYS[weekday]} — حصص الجدول المعتمد</b>
          {slots.length === 0 && <p style={{color: '#4a6072'}}>لا توجد حصص معتمدة لهذا الفصل في هذا اليوم.</p>}
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(140px,1fr))', gap: 8, marginTop: 8}}>
            {slots.map(s => (
              <button key={s.period} type="button" onClick={() => openPeriod(s.period)}
                style={{minHeight: 64, borderRadius: 14, border: `2px solid ${period === s.period ? t.primary : '#d5e0e8'}`, background: recorded.has(s.period) ? t.soft : 'white', fontFamily: 'inherit', cursor: 'pointer', textAlign: 'center'}}>
                <b>{periodName(s.period)}</b>
                <small style={{display: 'block'}}>{subjects.get(s.subject_id ?? '') ?? ''} {teachers.get(s.teacher_id) ? `— ${teachers.get(s.teacher_id)}` : ''}</small>
                <small style={{display: 'block', color: recorded.has(s.period) ? '#1d6f6b' : '#4a6072'}}>{recorded.has(s.period) ? 'مسجّلة — يمكن التصحيح' : 'لم تُسجّل'}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      {period != null && (
        <section style={{marginTop: 16, background: 'white', borderRadius: 16, padding: 12}}>
          <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10}}>
            <button type="button" onClick={markAllPresent} style={{minHeight: 44, padding: '0 16px', borderRadius: 12, border: 0, background: t.primary, color: 'white', fontFamily: 'inherit', fontWeight: 700}}>الكل حاضر</button>
            <button type="button" disabled={busy} onClick={save} style={{minHeight: 44, padding: '0 16px', borderRadius: 12, border: 0, background: '#1d6f6b', color: 'white', fontFamily: 'inherit', fontWeight: 700}}>{busy ? 'جارٍ الحفظ...' : recorded.has(period) ? 'حفظ التصحيح' : 'حفظ الحصة'}</button>
          </div>
          <p style={{marginTop: 0, color: '#4a6072'}}>{slot ? `${periodName(period)} — ${subjects.get(slot.subject_id ?? '') ?? ''}` : periodName(period)}. اضغط اسم {girls ? 'الطالبة' : 'الطالب'} لتسجيل الغياب.</p>
          <div style={{display: 'grid', gap: 8}}>
            {students.map(s => {
              const absent = marks[s.id] === 'absent';
              return (
                <button key={s.id} type="button" onClick={() => toggleAbsent(s.id)}
                  style={{minHeight: 52, borderRadius: 12, border: `1.5px solid ${absent ? '#a12222' : '#d5e0e8'}`, background: absent ? '#fde2e2' : 'white', fontFamily: 'inherit', textAlign: 'right', padding: '8px 12px', cursor: 'pointer'}}>
                  <b>{s.full_name}</b>
                  <small style={{display: 'block', color: absent ? '#a12222' : '#1d6f6b'}}>{absent ? 'غائب' : marks[s.id] === 'late' ? 'متأخر' : marks[s.id] === 'excused' ? 'بعذر' : 'حاضر'}</small>
                  {office[s.id] && <small style={{display: 'block', color: '#a12222'}}>سجّلت الإدارة: {office[s.id]}</small>}
                </button>
              );
            })}
          </div>
        </section>
      )}
      <Link href="/principal" style={{display: 'block', marginTop: 20, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى الرئيسية</Link>
    </main>
  );
}
