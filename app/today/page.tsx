'use client';
import {useCallback, useEffect, useMemo, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';
import {appHome, isManager} from '../../lib/roles';
import {HomeLink} from '../_components/HomeLink';
import {todayLocal} from '../../lib/dates';
import {fetchAll} from '../../lib/fetch-all';
import {longDay, parentMessage, summaryCard, summaryText, waLink, type Summary} from '../../lib/messages';
import {repeatedAbsence, STREAK_LIMIT, MONTH_LIMIT, type AbsentRow} from '../../lib/alerts';
import {currentPeriod, schoolWeekday} from '../../lib/schedule';
import {activeStages, stageIndex, stagePeriods, useBell} from '../../lib/bell';
import {flush, flushPeriods, pendingCount, queuedPeriods} from '../../lib/offline';
import {savePeriods} from '../../lib/attendance';
import {subscribeTeacherTimetable} from '../../lib/timetable-live';
import {loadMyCovers, loadVisibleClasses} from '../../lib/my-classes';

type Cls = {id: string; name: string; stage?: string | null};
type Stu = {id: string; full_name: string; class_id: string; guardian_phone: string | null};
type Att = {student_id: string; status: 'present' | 'absent' | 'late' | 'excused'};
type Beh = {category: 'positive' | 'negative'};
type Slot = {period: number; class_id: string};
type CoverSlot = {period: number; class_name: string; subject_name: string | null; absent_name: string | null; class_id?: string};

// شاشة «اليوم»: كل ما يهم المعلم أو الإدارة صباحًا في مكان واحد.
export default function Today() {
  const {ready, profile, theme: t} = useSchool();
  const bell = useBell(); // أوقات الحصص لكل مرحلة من «الجرس المدرسي»
  const [day] = useState(todayLocal());
  const [classes, setClasses] = useState<Cls[]>([]);
  const [students, setStudents] = useState<Stu[]>([]);
  const [att, setAtt] = useState<Att[]>([]);
  const [beh, setBeh] = useState<Beh[]>([]);
  const [absentHist, setAbsentHist] = useState<AbsentRow[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [covers, setCovers] = useState<CoverSlot[]>([]);
  const [pending, setPending] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [names, setNames] = useState(true);
  const [note, setNote] = useState('');

  const girls = profile?.schools?.school_type === 'girls';
  const school = profile?.schools?.name || 'المدرسة';
  const manager = isManager(profile?.role);

  const load = useCallback(async () => {
    setError('');
    try {
      const db = supabase();
      // حدود اليوم بتوقيت الجهاز، ثم نحوّلها إلى ISO للمقارنة مع created_at.
      const [y, m, d] = day.split('-').map(Number);
      const from = new Date(y, m - 1, d).toISOString();
      const to = new Date(y, m - 1, d + 1).toISOString();
      const since = new Date(y, m - 1, d - 35);
      const sinceDay = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, '0')}-${String(since.getDate()).padStart(2, '0')}`;
      const wd = schoolWeekday(new Date(y, m - 1, d));
      const {data: {session}} = await db.auth.getSession();
      // ما حُفظ دون اتصال يُرفع أولًا حتى تظهر الأرقام صحيحة.
      if (session && queuedPeriods().length > 0) await flushPeriods(session.user.id, rows => savePeriods(db, rows));
      if (session && pendingCount() > 0) await flush(session.user.id, rows => db.from('attendance').upsert(rows, {onConflict: 'student_id,day', ignoreDuplicates: true}));
      setPending(pendingCount() + queuedPeriods().length);
      const [c, s, a, b, h, tt] = await Promise.all([
        fetchAll<Cls>((f, e) => db.from('classes').select('id,name,stage').order('name').order('id').range(f, e)),
        fetchAll<Stu>((f, e) => db.from('students').select('id,full_name,class_id,guardian_phone').order('full_name').order('id').range(f, e)),
        fetchAll<Att>((f, e) => db.from('attendance').select('student_id,status').eq('day', day).order('student_id').range(f, e)),
        fetchAll<Beh>((f, e) => db.from('behavior').select('category').gte('created_at', from).lt('created_at', to).order('created_at').order('id').range(f, e)),
        fetchAll<AbsentRow>((f, e) => db.from('attendance').select('student_id,day').eq('status', 'absent').gte('day', sinceDay).order('day').order('id').range(f, e)),
        wd === null || !session ? Promise.resolve([] as Slot[]) : fetchAll<Slot>((f, e) => db.from('timetable').select('period,class_id').eq('teacher_id', session.user.id).eq('weekday', wd).order('period').range(f, e)).catch(() => [] as Slot[]),
      ]);
      // حصص الانتظار اختيارية: لا تعطّل الشاشة إن لم تُنفَّذ migration 025
      const cv = await db.rpc('my_cover_lessons', {p_day: day});
      const mineCovers = session && !cv.error && (cv.data ?? []).length ? await loadMyCovers(db, session.user.id) : [];
      setCovers(cv.error ? [] : ((cv.data ?? []) as CoverSlot[]).map(x => ({...x, class_id: mineCovers.find(m => m.period === x.period)?.class_id})));
      if (!isManager(profile?.role) && session) {
        const mine = await loadVisibleClasses(db, {schoolId: profile!.school_id, manager: false, teacherId: session.user.id});
        const ids = new Set(mine.map(x => x.id));
        setClasses(c.filter(x => ids.has(x.id)));
        setStudents(s.filter(x => ids.has(x.class_id)));
      } else {
        setClasses(c); setStudents(s);
      }
      setAtt(a); setBeh(b); setAbsentHist(h); setSlots(tt); setLoaded(true);
    } catch { setError('تعذر تحميل بيانات اليوم. تحقق من الاتصال وحاول مرة أخرى.'); }
  }, [day, profile?.role, profile?.school_id]);
  useEffect(() => { if (ready) load(); }, [ready, load]);
  useEffect(() => {
    if (!ready || isManager(profile?.role)) return;
    const db = supabase();
    let stop = () => {};
    db.auth.getUser().then(({data: {user}}) => {
      if (!user) return;
      stop = subscribeTeacherTimetable(db, user.id, load);
    });
    return () => stop();
  }, [ready, profile?.role, load]);

  const summary: Summary = useMemo(() => {
    const status = new Map(att.map(r => [r.student_id, r.status]));
    const counts = {present: 0, absent: 0, late: 0, excused: 0};
    const rows = classes.map(c => {
      const list = students.filter(s => s.class_id === c.id);
      const recorded = list.some(s => status.has(s.id));
      const absent: string[] = [], late: string[] = [];
      for (const s of list) {
        const st = status.get(s.id);
        if (!st) continue;
        counts[st]++;
        if (st === 'absent') absent.push(s.full_name);
        if (st === 'late') late.push(s.full_name);
      }
      return {name: c.name, recorded, absent, late};
    });
    return {
      school, day, counts, classes: rows,
      classesTotal: classes.length, classesRecorded: rows.filter(r => r.recorded).length,
      positive: beh.filter(x => x.category === 'positive').length, negative: beh.filter(x => x.category === 'negative').length,
    };
  }, [classes, students, att, beh, school, day]);

  const needFollowUp = useMemo(() => {
    const status = new Map(att.map(r => [r.student_id, r.status]));
    const cname = new Map(classes.map(c => [c.id, c.name]));
    return students
      .filter(s => status.get(s.id) === 'absent' || status.get(s.id) === 'late')
      .map(s => ({id: s.id, name: s.full_name, phone: s.guardian_phone, cls: cname.get(s.class_id) ?? '', status: status.get(s.id) as 'absent' | 'late'}));
  }, [students, att, classes]);

  const alerts = useMemo(() => {
    const recorded = new Set(att.map(r => r.student_id));
    const name = new Map(students.map(x => [x.id, x]));
    const cname = new Map(classes.map(c => [c.id, c.name]));
    return repeatedAbsence(absentHist, recorded, day).flatMap(f => {
      const st = name.get(f.studentId);
      return st ? [{...f, name: st.full_name, phone: st.guardian_phone, cls: cname.get(st.class_id) ?? ''}] : [];
    });
  }, [absentHist, att, students, classes, day]);

  const stages = activeStages(bell.settings);
  const periodsFor = (classStage?: string | null) => stagePeriods(stages[stageIndex(stages, classStage)]);
  const periodNow = currentPeriod(new Date(), periodsFor(classes.find(c => slots.some(sl => sl.class_id === c.id))?.stage));
  const mySlots = slots.map(sl => {
    const c = classes.find(x => x.id === sl.class_id);
    return {...sl, cls: c?.name ?? '', time: periodsFor(c?.stage).find(p => p.n === sl.period)?.start ?? ''};
  });

  const text = summaryText(summary, names);

  async function copy() {
    try { await navigator.clipboard.writeText(text); setNote('تم نسخ الملخص'); } catch { setNote('تعذر النسخ، استخدم زر واتساب'); }
  }
  async function shareCard() {
    let blob: Blob | null = null;
    try { blob = await summaryCard(summary, t); } catch { blob = null; }
    if (!blob) { setNote('تعذر إنشاء الصورة'); return; }
    const file = new File([blob], `madar-${day}.png`, {type: 'image/png'});
    if (navigator.canShare?.({files: [file]})) {
      try { await navigator.share({files: [file], title: 'ملخص اليوم'}); return; } catch { /* أُلغيت المشاركة */ }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    setNote('تم حفظ الصورة على جهازك');
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const box = {background: 'white', borderRadius: 16, padding: '14px 16px'} as const;
  const btn = {minHeight: 44, padding: '0 16px', borderRadius: 12, border: `1.5px solid ${t.primary}`, background: 'white', color: t.primary, fontFamily: 'inherit', fontWeight: 700, fontSize: 15, cursor: 'pointer', textDecoration: 'none', display: 'inline-flex', alignItems: 'center'} as const;
  const stat = (label: string, n: number, color: string) => (
    <div key={label} style={{...box, textAlign: 'center'}}>
      <div style={{fontSize: 34, fontWeight: 800, color}}>{n}</div><div style={{color: '#4a6072'}}>{label}</div>
    </div>
  );

  return (
    <main style={{maxWidth: 760, margin: 'auto', padding: 20}}>
      <HomeLink role={profile?.role} theme={t}/>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0}}>اليوم</h1>
        <p style={{margin: '6px 0 0'}}>{longDay(day)} — {school}</p>
      </div>

      {error && <p role="alert" style={{color: '#a12222'}}>{error} <button type="button" onClick={load} style={btn}>إعادة المحاولة</button></p>}
      {!loaded && !error && <p>جارٍ تحميل بيانات اليوم...</p>}
      {pending > 0 && <p role="status" style={{padding: '10px 14px', borderRadius: 12, background: '#fff4e5', color: '#6b3a00'}}>بانتظار الرفع: {pending} سجل غياب. سيُرفع عند عودة الاتصال.</p>}

      {loaded && <>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10, margin: '16px 0'}}>
          {stat('حاضر', summary.counts.present, '#1d6f6b')}
          {stat('غائب', summary.counts.absent, '#a12222')}
          {stat('متأخر', summary.counts.late, '#b26a00')}
          {stat('بعذر', summary.counts.excused, '#4a6072')}
        </div>

        {alerts.length > 0 && (
          <section style={{...box, marginBottom: 14, boxShadow: 'inset 0 0 0 1.5px #f5c6c1'}}>
            <h2 style={{margin: '0 0 4px', fontSize: 18, color: '#a12222'}}>غياب متكرر يحتاج متابعة</h2>
            <p style={{margin: '0 0 10px', fontSize: 14, color: '#4a6072'}}>غياب {STREAK_LIMIT} أيام دراسية متتالية، أو {MONTH_LIMIT} أيام فأكثر هذا الشهر.</p>
            <div style={{display: 'grid', gap: 8}}>
              {alerts.map(a => (
                <div key={a.studentId} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10}}>
                  <span><strong>{a.name}</strong> <small style={{color: '#4a6072'}}>({a.cls} — {a.streak >= STREAK_LIMIT ? `${a.streak} أيام متتالية` : `${a.month} أيام هذا الشهر`})</small></span>
                  <a href={waLink(parentMessage(a.name, 'absent', {school, girls, day}), a.phone)} target="_blank" rel="noopener noreferrer" style={btn}>رسالة لولي الأمر</a>
                </div>
              ))}
            </div>
          </section>
        )}

        {covers.length > 0 && (
          <section style={{...box, marginBottom: 14, border: '2px solid #c98a1b'}}>
            <h2 style={{margin: '0 0 10px', fontSize: 18}}>حصص الانتظار اليوم</h2>
            <div style={{display: 'grid', gap: 8}}>
              {covers.map(cv => (
                <div key={cv.period} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 12, background: cv.period === periodNow ? t.soft : 'transparent'}}>
                  <span><strong>الحصة {cv.period}</strong> <small style={{color: '#4a6072'}}>{periodsFor(null).find(p => p.n === cv.period)?.start ?? ''} — {cv.class_name}{cv.subject_name ? ` — ${cv.subject_name}` : ''}{cv.absent_name ? ` (بدل ${cv.absent_name})` : ''}{cv.period === periodNow ? ' (الآن)' : ''}</small></span>
                  {cv.class_id && <Link href={`/classes/attendance?id=${cv.class_id}&period=${cv.period}`} style={btn}>الغياب</Link>}
                </div>
              ))}
            </div>
          </section>
        )}

        {mySlots.length > 0 && (
          <section style={{...box, marginBottom: 14}}>
            <h2 style={{margin: '0 0 10px', fontSize: 18}}>حصصك اليوم</h2>
            <div style={{display: 'grid', gap: 8}}>
              {mySlots.map(sl => (
                <div key={sl.period} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 12, background: sl.period === periodNow ? t.soft : 'transparent'}}>
                  <span><strong>الحصة {sl.period}</strong> <small style={{color: '#4a6072'}}>{sl.time} — {sl.cls}{sl.period === periodNow ? ' (الآن)' : ''}</small></span>
                  <Link href={`/classes/attendance?id=${sl.class_id}`} style={btn}>الغياب</Link>
                </div>
              ))}
            </div>
          </section>
        )}

        <section style={{...box, marginBottom: 14}}>
          <h2 style={{margin: '0 0 10px', fontSize: 18}}>{manager ? 'الفصول' : 'فصولك'} — سُجّل {summary.classesRecorded} من {summary.classesTotal}</h2>
          {classes.length === 0 && <p style={{margin: 0}}>لا توجد فصول ظاهرة لك بعد.{manager ? ' أضفها من «الفصول والطلاب».' : ' اطلب من الإدارة إسنادك إلى فصل.'}</p>}
          <div style={{display: 'grid', gap: 8}}>
            {summary.classes.map((c, i) => (
              <div key={classes[i].id} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: i ? '1px solid #f8e8ed' : 0}}>
                <div>
                  <strong>{c.name}</strong>
                  <div style={{fontSize: 14, color: c.recorded ? '#1d6f6b' : '#b26a00'}}>
                    {c.recorded ? `سُجّل — غائب ${c.absent.length}، متأخر ${c.late.length}` : 'لم يُسجَّل بعد'}
                  </div>
                </div>
                <Link href={`/classes/attendance?id=${classes[i].id}`} style={{...btn, background: c.recorded ? 'white' : t.primary, color: c.recorded ? t.primary : 'white'}}>{c.recorded ? 'تعديل' : 'سجّل الغياب'}</Link>
              </div>
            ))}
          </div>
        </section>

        {needFollowUp.length > 0 && (
          <section style={{...box, marginBottom: 14}}>
            <h2 style={{margin: '0 0 4px', fontSize: 18}}>رسائل أولياء الأمور</h2>
            <p style={{margin: '0 0 10px', fontSize: 14, color: '#4a6072'}}>يفتح واتساب برسالة جاهزة. إن كان رقم ولي الأمر محفوظًا تُفتح محادثته مباشرة، وإلا تختار جهة الاتصال بنفسك. تُضاف الأرقام من صفحة الفصل.</p>
            <div style={{display: 'grid', gap: 8}}>
              {needFollowUp.map(s => (
                <div key={s.id} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10}}>
                  <span><strong>{s.name}</strong> <small style={{color: '#4a6072'}}>({s.cls} — {s.status === 'absent' ? 'غائب' : 'متأخر'})</small></span>
                  <a href={waLink(parentMessage(s.name, s.status, {school, girls, day}), s.phone)} target="_blank" rel="noopener noreferrer" style={btn}>رسالة لولي الأمر</a>
                </div>
              ))}
            </div>
          </section>
        )}

        <section style={{...box, marginBottom: 14}}>
          <h2 style={{margin: '0 0 10px', fontSize: 18}}>ملخص اليوم للمشاركة</h2>
          <label style={{display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10}}>
            <input type="checkbox" checked={names} onChange={e => setNames(e.target.checked)}/> تضمين أسماء الغائبين والمتأخرين
          </label>
          <pre style={{whiteSpace: 'pre-wrap', fontFamily: 'inherit', background: t.soft, borderRadius: 12, padding: 12, margin: '0 0 12px', lineHeight: 1.8}}>{text}</pre>
          <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
            <a href={waLink(text)} target="_blank" rel="noopener noreferrer" style={{...btn, background: t.primary, color: 'white'}}>إرسال عبر واتساب</a>
            <button type="button" onClick={copy} style={btn}>نسخ النص</button>
            <button type="button" onClick={shareCard} style={btn}>بطاقة صورة (أرقام فقط)</button>
          </div>
          {note && <p role="status" style={{color: '#1d6f6b', marginBottom: 0}}>{note}</p>}
        </section>

        <div style={{display: 'flex', gap: 10, flexWrap: 'wrap'}}>
          <Link href="/classes" style={btn}>الفصول والطلاب</Link>
          <Link href="/my-timetable" style={btn}>جدولي</Link>
          <Link href={appHome(profile?.role, profile?.schools?.solo)} style={btn}>لوحة التحكم</Link>
        </div>
      </>}
    </main>
  );
}
