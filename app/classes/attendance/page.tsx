'use client';
import {Suspense, useCallback, useEffect, useMemo, useState} from 'react';
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {useSchool} from '../../../lib/useSchool';
import {isManager} from '../../../lib/roles';
import {loadMyCovers, teacherCanOpenClass} from '../../../lib/my-classes';
import {currentUserId} from '../../../lib/session';
import {savePeriods} from '../../../lib/attendance';
import {todayLocal, STATUS_LABEL} from '../../../lib/dates';
import {parentMessage, waLink} from '../../../lib/messages';
import {cacheClass, enqueuePeriods, flush, flushPeriods, isOffline, pendingCount, queuedPeriods, readClass, type PeriodRow} from '../../../lib/offline';
import {normalizePhone} from '../../../lib/phone';
import {activeStages, normalizeBell, periodName, stageIndex, stagePeriods, toMin, type Period} from '../../../lib/bell';
import {HomeLink} from '../../_components/HomeLink';

type Student = {id: string; full_name: string; guardian_phone: string | null};
type Status = 'present' | 'absent' | 'late' | 'excused';
const ORDER: Status[] = ['present', 'absent', 'late', 'excused'];
const COLOR: Record<Status, string> = {present: '#1d6f6b', absent: '#a12222', late: '#b26a00', excused: '#4a6072'};
const ICON: Record<Status, string> = {present: '✓', absent: '✗', late: '⏱', excused: '✉'};
const DEFAULT_PERIODS: Period[] = Array.from({length: 7}, (_, i) => ({n: i + 1, start: '00:00', end: '00:00'}));

// تسجيل الغياب بالحصة: /classes/attendance?id=...
// صف لكل طالب، وعمود لكل حصة (الأولى، الثانية، ...) حسب أوقات الجرس لمرحلة الفصل.
export default function AttendancePage() {
  return <Suspense fallback={null}><Attendance /></Suspense>;
}

function Attendance() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const focusPeriod = Number(params.get('period') || 0);
  const {ready, profile, theme: t} = useSchool();
  const [className, setClassName] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [periods, setPeriods] = useState<Period[]>(DEFAULT_PERIODS);
  const [timed, setTimed] = useState(false);
  // حصص الانتظار فقط حين يكون الفصل لزميل؛ null يعني أن الفصل من فصول المستخدم.
  const [coverOnly, setCoverOnly] = useState<number[] | null>(null);
  const [day, setDay] = useState(todayLocal());
  // marks[طالب][حصة]
  const [marks, setMarks] = useState<Record<string, Record<number, Status>>>({});
  // ما سجّلته الإدارة لليوم كله ويختلف عن الحصص (غياب، انصراف مبكر...)
  const [office, setOffice] = useState<Record<string, string>>({});
  const [savedCols, setSavedCols] = useState<Set<number>>(new Set());
  const [dirty, setDirty] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [pending, setPending] = useState(0);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(i); }, []);

  const countPending = () => pendingCount() + queuedPeriods().length;

  // رفع ما حُفظ دون اتصال متى عادت الشبكة.
  const sync = useCallback(async () => {
    if (!profile || countPending() === 0) { setPending(countPending()); return; }
    const userId = await currentUserId(supabase());
    if (!userId) return;
    const a = await flushPeriods(userId, rows => savePeriods(supabase(), rows));
    // طابور النسخ القديمة: نضيف الأيام الناقصة فقط، ولا نكتب فوق ما سُجّل بعدها.
    const b = await flush(userId, rows => supabase().from('attendance').upsert(rows, {onConflict: 'student_id,day', ignoreDuplicates: true}));
    setPending(a.left + b.left);
    if (a.sent + b.sent > 0) setMsg('تم رفع سجلات الغياب التي كانت بانتظار الاتصال');
  }, [profile]);
  useEffect(() => {
    setPending(countPending());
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
      // دون اتصال: نفتح آخر نسخة محفوظة من الفصل.
      const cached = readClass(id);
      const useCached = () => {
        if (!cached) return false;
        setClassName(cached.name); setStudents(cached.students); setLoaded(true); setOffline(true); return true;
      };
      if (isOffline() && useCached()) return;
      const db = supabase();
      const {data: {user}} = await db.auth.getUser();
      let cover: number[] | null = null;
      if (profile && !await teacherCanOpenClass(db, {schoolId: profile.school_id, manager: isManager(profile.role), teacherId: user?.id, classId: id})) {
        const mine = user ? (await loadMyCovers(db, user.id)).filter(x => x.class_id === id).map(x => x.period) : [];
        if (!mine.length) { setError('هذا الفصل ليس من فصولك'); return; }
        cover = mine;
      }
      setCoverOnly(cover);
      const [c, s, b] = await Promise.all([
        db.from('classes').select('name,stage').eq('id', id).single(),
        db.from('students').select('id,full_name,guardian_phone').eq('class_id', id).order('full_name'),
        db.from('school_bell').select('settings').maybeSingle(),
      ]);
      if (!b.error && b.data) {
        const stages = activeStages(normalizeBell(b.data.settings));
        const ps = stagePeriods(stages[stageIndex(stages, (c.data as {stage?: string} | null)?.stage)]);
        if (ps.length) { setPeriods(ps); setTimed(true); }
      }
      if (c.error || s.error) {
        if (!useCached()) setError('تعذر تحميل الفصل');
        return;
      }
      setClassName(c.data.name); setStudents(s.data ?? []); setLoaded(true);
      // فصل الزميل لا يُحفظ على الجهاز، فالوصول إليه ينتهي بنهاية اليوم.
      if (!cover) cacheClass(id, {name: c.data.name, students: s.data ?? []});
    })();
  }, [ready, id]);

  // عند تغيير اليوم: نحمّل ما سُجل من الحصص.
  const load = useCallback(async () => {
    if (!students.length) return;
    setMsg(''); setError(''); setDirty(new Set());
    const m: Record<string, Record<number, Status>> = {};
    for (const s of students) m[s.id] = {};
    const ids = students.map(s => s.id);
    const cols = new Set<number>();
    // ما حُفظ على الجهاز ولم يُرفع بعد يظهر كما تركه المعلم.
    const addQueued = () => {
      for (const r of queuedPeriods()) if (r.day === day && m[r.student_id]) { m[r.student_id][r.period] = r.status as Status; cols.add(r.period); }
    };
    if (isOffline()) { addQueued(); setMarks(m); setSavedCols(cols); return; }
    const [{data, error}, daily] = await Promise.all([
      supabase().from('period_attendance').select('student_id,period,status').eq('day', day).in('student_id', ids),
      supabase().from('attendance').select('student_id,status,reason').eq('day', day).in('student_id', ids),
    ]);
    if (error) {
      if (!isOffline() && !/period_attendance/.test(error.message)) setError('تعذر تحميل غياب هذا اليوم');
      if (/period_attendance/.test(error.message)) setError('شغّل ملف madar-principal-all.sql في Supabase لتفعيل الغياب بالحصة');
      addQueued(); setMarks(m); setSavedCols(cols); return;
    }
    for (const r of data ?? []) { (m[r.student_id] ??= {})[r.period] = r.status as Status; cols.add(r.period); }
    const first = cols.size ? Math.min(...cols) : 0;
    setOffice(Object.fromEntries((daily.data ?? [])
      .filter(r => r.reason || r.status !== ((first && m[r.student_id]?.[first]) || 'present'))
      .map(r => [r.student_id, r.reason || STATUS_LABEL[r.status as Status]])));
    addQueued(); setMarks(m); setSavedCols(cols);
  }, [students, day]);
  useEffect(() => { load(); }, [load]);

  // الحصة التي لم يبدأ وقتها اليوم مقفلة.
  const minutes = now.getHours() * 60 + now.getMinutes();
  const isToday = day === todayLocal();
  const notMine = (p: Period) => coverOnly !== null && !coverOnly.includes(p.n);
  const locked = (p: Period) => notMine(p) || (timed && isToday && toMin(p.start) > minutes);
  const current = timed && isToday ? periods.find(p => minutes >= toMin(p.start) && minutes < toMin(p.end))?.n : undefined;

  const statusOf = (sid: string, n: number): Status => marks[sid]?.[n] ?? 'present';
  const touch = (n: number) => setDirty(d => new Set(d).add(n));
  function cycle(sid: string, n: number) {
    const next = ORDER[(ORDER.indexOf(statusOf(sid, n)) + 1) % ORDER.length];
    setMarks(m => ({...m, [sid]: {...m[sid], [n]: next}}));
    touch(n);
  }
  function allPresent(n: number) {
    setMarks(m => { const x = {...m}; for (const s of students) x[s.id] = {...x[s.id], [n]: 'present'}; return x; });
    touch(n);
  }
  function absentAllDay(sid: string) {
    const open = periods.filter(p => !locked(p)).map(p => p.n);
    setMarks(m => ({...m, [sid]: {...m[sid], ...Object.fromEntries(open.map(n => [n, 'absent' as Status]))}}));
    setDirty(d => { const x = new Set(d); open.forEach(n => x.add(n)); return x; });
  }

  const absentToday = useMemo(() => students.filter(s => periods.some(p => savedCols.has(p.n) && statusOf(s.id, p.n) !== 'present')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [students, periods, savedCols, marks]);

  async function save() {
    if (dirty.size === 0) return;
    const userId = await currentUserId(supabase());
    const schoolId = profile?.school_id;
    if (!userId || !schoolId) { setError('انتهت جلسة الدخول. سجّل الدخول ثم أعد الحفظ.'); return; }
    setBusy(true); setError(''); setMsg('');
    const cols = [...dirty].sort((a, b) => a - b);
    const rows: PeriodRow[] = students.flatMap(s => cols.map(n => ({school_id: schoolId, student_id: s.id, day, period: n, status: statusOf(s.id, n), recorded_by: userId})));
    let failed = false, network = false;
    if (isOffline()) { failed = true; network = true; }
    else {
      const {error: e} = await savePeriods(supabase(), rows);
      failed = !!e;
      network = !!e && /fetch|network|failed to|timeout/i.test(e.message);
      if (e && /period_attendance/.test(e.message)) { setBusy(false); setError('شغّل ملف madar-principal-all.sql في Supabase لتفعيل الغياب بالحصة'); return; }
    }
    setBusy(false);
    const names = cols.map(n => `الحصة ${periodName(n)}`).join('، ');
    if (failed && !network) { setError('تعذر حفظ الغياب. حاول مرة أخرى.'); return; }
    if (failed) {
      enqueuePeriods(rows); setPending(countPending());
      setMsg(`حُفظ غياب ${names} على جهازك، وسيُرفع تلقائيًا عند عودة الاتصال`);
      setSavedCols(new Set([...savedCols, ...cols])); setDirty(new Set());
      return;
    }
    await load(); // يظهر ما رصده غيرنا في هذه الأثناء
    setMsg(`تم حفظ غياب ${names}`);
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
  const cell: React.CSSProperties = {padding: '6px 4px', textAlign: 'center', borderBottom: '1px solid #e6edf4'};
  return (
    <main style={{maxWidth: 1100, margin: 'auto', padding: 20}}>
      <HomeLink role={profile?.role} theme={t}/>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0}}>تسجيل الغياب بالحصة</h1>
        <p style={{margin: '6px 0 0'}}>{loaded ? `فصل: ${className} — ${students.length} ${girls ? 'طالبة' : 'طالب'}` : error ? 'لم تُحمّل بيانات الفصل' : `جارٍ تحميل ${girls ? 'الطالبات' : 'الطلاب'}...`}</p>
      </div>

      {(offline || pending > 0) && (
        <p role="status" style={{margin: '12px 0 0', padding: '10px 14px', borderRadius: 12, background: '#fff4e5', color: '#6b3a00', fontSize: 15}}>
          {offline ? 'لا يوجد اتصال الآن. يمكنك التسجيل وسيُحفظ على جهازك.' : ''}
          {pending > 0 ? ` بانتظار الرفع: ${pending} سجل.` : ''}
        </p>
      )}

      <div style={{display: 'flex', gap: 10, alignItems: 'center', margin: '14px 0', flexWrap: 'wrap'}}>
        <label htmlFor="day" style={{fontWeight: 700}}>التاريخ</label>
        <input id="day" type="date" disabled={coverOnly !== null} value={day} max={todayLocal()} onChange={e => e.target.value && setDay(e.target.value)} style={{padding: 10, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16}}/>
        <small style={{color: '#4a6072'}}>اضغط على الخانة لتغيير الحالة: حاضر ← غائب ← متأخر ← بعذر</small>
      </div>

      {coverOnly && <p role="status" style={{fontWeight: 700}}>حصة انتظار: يمكنك رصد {coverOnly.map(n => `الحصة ${periodName(n)}`).join('، ')} في هذا الفصل اليوم فقط.</p>}
      {focusPeriod > 0 && <p role="status" style={{fontWeight: 700}}>الحصة المحددة للتحضير: {periodName(focusPeriod)}</p>}
      {!loaded && !error && <p role="status">جارٍ التحميل...</p>}
      {loaded && students.length === 0 && !error && <p>لا يوجد طلاب في هذا الفصل بعد. أضفهم من صفحة الفصل.</p>}
      {students.length > 0 && (
        <div style={{overflowX: 'auto', background: 'white', borderRadius: 16}}>
          <table style={{width: '100%', borderCollapse: 'collapse', minWidth: 160 + periods.length * 104}}>
            <thead>
              <tr style={{background: t.soft}}>
                <th style={{...cell, textAlign: 'right', padding: '10px 12px', position: 'sticky', right: 0, background: t.soft}}>{girls ? 'الطالبة' : 'الطالب'}</th>
                {periods.map(p => (
                    <th key={p.n} style={{...cell, minWidth: 96, background: focusPeriod === p.n || current === p.n ? t.accent : undefined}}>
                    <div>الحصة {periodName(p.n)}</div>
                    {timed && <small style={{fontWeight: 400, color: '#4a6072'}}>{p.start}</small>}
                    <div style={{marginTop: 4}}>
                      {locked(p)
                        ? <small style={{color: '#8a99a8'}}>🔒 {notMine(p) ? 'ليست حصتك' : 'لم يحن وقتها'}</small>
                        : <button type="button" onClick={() => allPresent(p.n)} style={{fontSize: 12, padding: '3px 8px', borderRadius: 8, border: `1px solid ${t.primary}`, background: savedCols.has(p.n) && !dirty.has(p.n) ? t.primary : 'white', color: savedCols.has(p.n) && !dirty.has(p.n) ? 'white' : t.primary, fontFamily: 'inherit', cursor: 'pointer'}}>
                            {savedCols.has(p.n) && !dirty.has(p.n) ? '✓ مرصودة' : 'الكل حاضر'}
                          </button>}
                    </div>
                  </th>
                ))}
                <th style={cell}>اليوم كله</th>
              </tr>
            </thead>
            <tbody>
              {students.map(s => (
                <tr key={s.id}>
                  <td style={{...cell, textAlign: 'right', padding: '8px 12px', fontWeight: 700, position: 'sticky', right: 0, background: 'white'}}>{s.full_name}{office[s.id] && <small style={{display: 'block', fontWeight: 400, color: COLOR.absent}}>سجّلت الإدارة: {office[s.id]}</small>}</td>
                  {periods.map(p => {
                    if (locked(p)) return <td key={p.n} style={cell}><small style={{color: '#b0bcc8'}}>🔒</small></td>;
                    const st = statusOf(s.id, p.n);
                    const recorded = savedCols.has(p.n) || dirty.has(p.n);
                    return (
                      <td key={p.n} style={cell}>
                        <button type="button" onClick={() => cycle(s.id, p.n)} aria-label={`${s.full_name}، الحصة ${periodName(p.n)}: ${STATUS_LABEL[st]}`}
                          style={{minWidth: 84, minHeight: 38, borderRadius: 10, border: `1.5px ${recorded ? 'solid' : 'dashed'} ${COLOR[st]}`, background: recorded && st !== 'present' ? COLOR[st] : 'white', color: recorded && st !== 'present' ? 'white' : COLOR[st], opacity: recorded ? 1 : .55, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'}}>
                          {ICON[st]} {STATUS_LABEL[st]}
                        </button>
                      </td>
                    );
                  })}
                  <td style={cell}>
                    <button type="button" onClick={() => absentAllDay(s.id)} style={{fontSize: 13, padding: '6px 10px', borderRadius: 10, border: `1px solid ${COLOR.absent}`, background: 'white', color: COLOR.absent, fontFamily: 'inherit', cursor: 'pointer'}}>غائب طوال اليوم</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {students.length > 0 && (
        <button type="button" disabled={busy || dirty.size === 0} onClick={save}
          style={{width: '100%', height: 54, marginTop: 16, border: 0, borderRadius: 14, background: t.primary, color: 'white', fontFamily: 'inherit', fontSize: 17, fontWeight: 700, opacity: dirty.size ? 1 : .5}}>
          {busy ? 'جارٍ الحفظ' : dirty.size ? `حفظ: ${[...dirty].sort((a, b) => a - b).map(n => `الحصة ${periodName(n)}`).join('، ')}` : 'اضغط على حصة لرصدها'}
        </button>
      )}
      {msg && <p role="status" style={{color: '#1d6f6b'}}>{msg}</p>}
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}

      {absentToday.length > 0 && (
        <section style={{marginTop: 18, background: 'white', borderRadius: 16, padding: 14}}>
          <h2 style={{margin: '0 0 8px', fontSize: 17}}>رسائل أولياء الأمور</h2>
          {absentToday.map(s => {
            const first = periods.find(p => savedCols.has(p.n) && statusOf(s.id, p.n) !== 'present')!;
            const st = statusOf(s.id, first.n);
            return (
              <div key={s.id} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid #eef2f6'}}>
                <span>{s.full_name} <small style={{color: COLOR[st]}}>({STATUS_LABEL[st]} من الحصة {periodName(first.n)})</small></span>
                <span style={{display: 'flex', gap: 10, alignItems: 'center'}}>
                  {!s.guardian_phone && !offline && <button type="button" onClick={() => savePhone(s)} style={{background: 'none', border: 0, padding: 0, color: '#4a6072', fontFamily: 'inherit', fontSize: 13, textDecoration: 'underline', cursor: 'pointer'}}>إضافة رقم ولي الأمر</button>}
                  <a target="_blank" rel="noopener noreferrer" style={{color: t.primary, fontWeight: 700, fontSize: 14}} href={waLink(parentMessage(s.full_name, st === 'late' ? 'late' : 'absent', {school, girls, day}), s.guardian_phone)}>رسالة لولي الأمر</a>
                </span>
              </div>
            );
          })}
        </section>
      )}

      {!coverOnly && <div style={{display: 'flex', justifyContent: 'space-between', marginTop: 20}}>
        <Link href={`/classes/report?id=${id}`} style={{color: t.primary, fontWeight: 700}}>تقرير الغياب الشهري</Link>
        <Link href={`/classes/view?id=${id}`} style={{color: t.primary, fontWeight: 700}}>العودة إلى الفصل</Link>
      </div>}
    </main>
  );
}
