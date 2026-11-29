'use client';
import {Suspense, useCallback, useEffect, useMemo, useState} from 'react';
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {useSchool} from '../../../lib/useSchool';
import {todayLocal, STATUS_LABEL} from '../../../lib/dates';
import {parentMessage, waLink} from '../../../lib/messages';
import {cacheClass, enqueue, flush, isOffline, pendingCount, readClass, type AttRow} from '../../../lib/offline';
import {normalizePhone} from '../../../lib/phone';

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
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [pending, setPending] = useState(0);

  // رفع ما حُفظ دون اتصال متى عادت الشبكة.
  const sync = useCallback(async () => {
    if (!profile || pendingCount() === 0) { setPending(pendingCount()); return; }
    const {data: {session}} = await supabase().auth.getSession();
    if (!session) return;
    const r = await flush(session.user.id, rows => supabase().from('attendance').upsert(rows, {onConflict: 'student_id,day'}));
    setPending(r.left);
    if (r.sent > 0) setMsg(`تم رفع ${r.sent} سجل غياب كان بانتظار الاتصال`);
  }, [profile]);
  useEffect(() => {
    setPending(pendingCount());
    const on = () => { setOffline(false); sync(); };
    const off = () => setOffline(true);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    setOffline(isOffline());
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, [sync]);
  useEffect(() => { if (ready) sync(); }, [ready, sync]);

  useEffect(() => {
    if (!ready || !id) return;
    (async () => {
      const db = supabase();
      const [c, s] = await Promise.all([
        db.from('classes').select('name').eq('id', id).single(),
        db.from('students').select('id,full_name,guardian_phone').eq('class_id', id).order('full_name'),
      ]);
      if (c.error || s.error) {
        // دون اتصال: نفتح آخر نسخة محفوظة من الفصل.
        const cached = readClass(id);
        if (cached) { setClassName(cached.name); setStudents(cached.students); setOffline(true); return; }
        setError('تعذر تحميل الفصل'); return;
      }
      setClassName(c.data.name); setStudents(s.data ?? []);
      cacheClass(id, {name: c.data.name, students: s.data ?? []});
    })();
  }, [ready, id]);

  // عند تغيير اليوم أو الطلاب: نحمّل ما سُجل سابقًا، والبقية «حاضر» افتراضيًا.
  useEffect(() => {
    if (!students.length) return;
    (async () => {
      setMsg(''); setError('');
      const {data, error} = await supabase().from('attendance').select('student_id,status,reason').eq('day', day).in('student_id', students.map(s => s.id));
      const m: Record<string, Status> = {}, rs: Record<string, string> = {};
      for (const s of students) m[s.id] = 'present';
      if (error) {
        if (!isOffline()) { setError('تعذر تحميل غياب هذا اليوم'); return; }
        setMarks(m); setReasons(rs); setSaved(false); return; // دون اتصال: نبدأ بالكل حاضر
      }
      for (const r of data ?? []) { m[r.student_id] = r.status as Status; if (r.reason) rs[r.student_id] = r.reason; }
      setMarks(m); setReasons(rs); setSaved((data ?? []).length > 0);
    })();
  }, [students, day]);

  const counts = useMemo(() => {
    const c: Record<Status, number> = {present: 0, absent: 0, late: 0, excused: 0};
    for (const s of students) c[marks[s.id] ?? 'present']++;
    return c;
  }, [students, marks]);

  async function save() {
    // getSession يقرأ من الجهاز، فيعمل دون اتصال بخلاف getUser.
    const {data: {session}} = await supabase().auth.getSession();
    const user = session?.user;
    const schoolId = profile?.school_id;
    if (!user || !schoolId) { setError('تعذر التحقق من الحساب'); return; }
    setBusy(true); setError(''); setMsg('');
    const rows: AttRow[] = students.map(s => {
      const st = marks[s.id] ?? 'present';
      const reason = st === 'present' ? null : (reasons[s.id] ?? '').trim().slice(0, 200) || null;
      return {school_id: schoolId, student_id: s.id, day, status: st, recorded_by: user.id, reason};
    });
    let failed = false;
    let network = false;
    if (isOffline()) { failed = true; network = true; }
    else {
      const {error} = await supabase().from('attendance').upsert(rows, {onConflict: 'student_id,day'});
      failed = !!error;
      // نخزّن للرفع لاحقًا فقط إن كان السبب انقطاع الشبكة، لا رفض الصلاحيات أو البيانات.
      network = !!error && /fetch|network|failed to|timeout/i.test(error.message);
    }
    setBusy(false);
    if (failed && !network) { setError('تعذر حفظ الغياب. حاول مرة أخرى.'); return; }
    if (failed) {
      // لا نضيّع عمل المعلم: نحفظه على الجهاز ويُرفع تلقائيًا عند عودة الاتصال.
      enqueue(rows); setPending(pendingCount()); setSaved(true);
      setMsg(`حُفظ غياب ${day} على جهازك، وسيُرفع تلقائيًا عند عودة الاتصال`);
      return;
    }
    setSaved(true); setMsg(`تم حفظ غياب ${day}`);
  }

  async function savePhone(s: Student) {
    const raw = window.prompt(`رقم جوال ولي أمر ${s.full_name} (مثال 0501234567)`, '');
    if (raw === null) return;
    const phone = raw.trim() ? normalizePhone(raw) : null;
    if (raw.trim() && !phone) { setError('رقم الجوال غير صالح'); return; }
    const {error} = await supabase().rpc('set_guardian_phone', {p_student_id: s.id, p_phone: phone});
    if (error) { setError('تعذر حفظ رقم ولي الأمر'); return; }
    setStudents(list => list.map(x => x.id === s.id ? {...x, guardian_phone: phone} : x));
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const school = profile?.schools?.name || 'المدرسة';
  const girls = profile?.schools?.school_type === 'girls';
  return (
    <main style={{maxWidth: 620, margin: 'auto', padding: 20}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0}}>تسجيل الغياب</h1>
        <p style={{margin: '6px 0 0'}}>فصل: {className} — {students.length} طالب</p>
      </div>

      {(offline || pending > 0) && (
        <p role="status" style={{margin: '12px 0 0', padding: '10px 14px', borderRadius: 12, background: '#fff4e5', color: '#6b3a00', fontSize: 15}}>
          {offline ? 'لا يوجد اتصال الآن. يمكنك التسجيل وسيُحفظ على جهازك.' : ''}
          {pending > 0 ? ` بانتظار الرفع: ${pending} سجل.` : ''}
        </p>
      )}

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
        {students.map(s => {
          const st = marks[s.id] ?? 'present';
          return (
            <div key={s.id} style={{background: 'white', borderRadius: 14, padding: '10px 14px'}}>
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8}}>
                <span style={{fontWeight: 700}}>{s.full_name}</span>
                {saved && (st === 'absent' || st === 'late') && (
                  <span style={{display: 'flex', gap: 10, alignItems: 'center'}}>
                    {!s.guardian_phone && !offline && <button type="button" onClick={() => savePhone(s)} style={{background: 'none', border: 0, padding: 0, color: '#4a6072', fontFamily: 'inherit', fontSize: 13, textDecoration: 'underline', cursor: 'pointer'}}>إضافة رقم ولي الأمر</button>}
                    <a target="_blank" rel="noopener noreferrer" style={{color: t.primary, fontWeight: 700, fontSize: 14}}
                      href={waLink(parentMessage(s.full_name, st, {school, girls, day}), s.guardian_phone)}>رسالة لولي الأمر</a>
                  </span>
                )}
              </div>
              <div role="group" aria-label={`حالة ${s.full_name}`} style={{display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6}}>
                {ORDER.map(o => {
                  const on = st === o;
                  return <button key={o} type="button" aria-pressed={on} onClick={() => setMarks(m => ({...m, [s.id]: o}))}
                    style={{minHeight: 40, borderRadius: 10, border: `1.5px solid ${COLOR[o]}`, background: on ? COLOR[o] : 'white', color: on ? 'white' : COLOR[o], fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'}}>{STATUS_LABEL[o]}</button>;
                })}
              </div>
              {st !== 'present' && (
                <input aria-label={`سبب ${STATUS_LABEL[st]} ${s.full_name}`} maxLength={200} placeholder="السبب (اختياري)" value={reasons[s.id] ?? ''}
                  onChange={e => setReasons(r => ({...r, [s.id]: e.target.value}))}
                  style={{width: '100%', boxSizing: 'border-box', marginTop: 8, padding: 10, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 15}}/>
              )}
            </div>
          );
        })}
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
