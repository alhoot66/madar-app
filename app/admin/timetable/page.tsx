'use client';
import {useEffect, useMemo, useState} from 'react';
import {flushSync} from 'react-dom';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {useAdmin} from '../../../lib/useAdmin';
import {PERIODS, WEEKDAYS} from '../../../lib/schedule';
import {activeStages, periodName, periodTime, stageIndex, useBell} from '../../../lib/bell';
import {capacityProblems, generateTimetable, planSwap} from '../../../lib/timetable-gen';
import {CoverLessons} from '../../_components/CoverLessons';
import {PRINT_CSS} from '../../_components/PrincipalShell';
import {GeneralTimetable} from '../../_components/GeneralTimetable';
import {TimetableSlotLabel} from '../../_components/TeacherWeekGrid';
import {ClassTimetablePrint} from '../../_components/ClassTimetablePrint';
import {TeacherWeekPrint, type TeacherWeekSheet} from '../../_components/TeacherWeekPrint';
import {usePrincipalName} from '../../_components/PrincipalName';

type Member = {user_id: string; full_name: string};
type Row = {id: string; name: string; stage?: string | null};
type Assignment = {id: string; teacher_id: string; class_id: string; subject_id: string; weekly_periods: number};
type Slot = {teacher_id: string; class_id: string; subject_id: string | null; weekday: number; period: number};

const card: React.CSSProperties = {background: 'white', borderRadius: 16, boxShadow: '0 4px 14px rgba(74,15,36,0.07)'};
const cell = (classId: string, d: number, p: number) => `${classId}|${d}|${p}`;

// جدول الحصص المدرسي بتبويبين: «جدول الحصص» و«حصص الانتظار» (غياب المعلمين وتوزيع حصصهم).
export default function TimetablePage() {
  const {ready, theme: t, profile} = useAdmin();
  const [tab, setTab] = useState<'timetable' | 'cover'>('timetable');
  useEffect(() => { try { if (new URLSearchParams(window.location.search).get('tab') === 'cover') setTab('cover'); } catch {} }, []);
  if (!ready || !profile) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const pick = (v: 'timetable' | 'cover') => {
    setTab(v);
    try { window.history.replaceState(null, '', v === 'cover' ? '?tab=cover' : window.location.pathname); } catch {}
  };
  const tabBtn = (v: 'timetable' | 'cover', label: string) => (
    <button type="button" onClick={() => pick(v)} style={{flex: 1, minHeight: 48, borderRadius: 14, border: `1.5px solid ${t.primary}`, background: tab === v ? t.primary : 'white', color: tab === v ? 'white' : t.primary, fontFamily: 'inherit', fontWeight: 700, fontSize: 16, cursor: 'pointer'}}>{label}</button>
  );
  return (
    <>
      <div className="no-print" style={{maxWidth: 980, margin: 'auto', padding: '20px 20px 0', display: 'flex', gap: 10}}>
        {tabBtn('timetable', 'جدول الحصص')}
        {tabBtn('cover', 'حصص الانتظار')}
      </div>
      {tab === 'timetable' ? <TimetableEditor/> : (
        <main style={{maxWidth: 980, margin: 'auto', padding: 20}}>
          <style>{PRINT_CSS}</style>
          <CoverLessons theme={t} girls={profile.schools?.school_type === 'girls'} schoolId={profile.school_id} school={profile.schools?.name}/>
          <Link href="/admin" className="no-print" style={{display: 'block', marginTop: 24, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى قسم الإدارة</Link>
        </main>
      )}
    </>
  );
}

// جدول حصص المدرسة: المدير يحدد عدد الحصص لكل إسناد، ثم يُنشأ الجدول تلقائيًا، ويعدّله، ويعتمده.
function TimetableEditor() {
  const {ready, theme: t, profile} = useAdmin();
  const girls = profile?.schools?.school_type === 'girls';
  const [teachers, setTeachers] = useState<Member[]>([]);
  const [classes, setClasses] = useState<Row[]>([]);
  const [subjects, setSubjects] = useState<Row[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({}); // خانة الفصل -> رقم الإسناد
  const [dirty, setDirty] = useState(false);
  const [view, setView] = useState<{kind: 'class' | 'teacher' | 'each' | 'all'; id: string}>({kind: 'class', id: ''});
  const [unplaced, setUnplaced] = useState<Record<string, number>>({});
  const [blocked, setBlocked] = useState<Set<string>>(new Set()); // معلم|يوم|حصة محجوزة
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const days = WEEKDAYS.length, periods = PERIODS.length;
  const principal = usePrincipalName();
  const bell = useBell(); // أوقات الحصص لكل مرحلة من «الجرس المدرسي»

  async function load() {
    const db = supabase();
    const [m, c, s, a, tt, bl] = await Promise.all([
      db.from('profiles').select('user_id,full_name,role').order('full_name'),
      db.from('classes').select('id,name,stage').order('name'),
      db.from('subjects').select('id,name').order('name'),
      db.from('teacher_assignments').select('id,teacher_id,class_id,subject_id,weekly_periods'),
      db.from('timetable').select('teacher_id,class_id,subject_id,weekday,period'),
      db.from('teacher_blocked_periods').select('teacher_id,weekday,period'),
    ]);
    if (m.error || c.error || s.error) { setError('تعذر التحميل'); return; }
    if (a.error || tt.error || bl.error) { setError('تعذر تحميل الجدول. تأكد من تنفيذ ملف 024_school_timetable.sql في Supabase.'); return; }
    const as = (a.data ?? []) as Assignment[];
    setTeachers((m.data ?? []).filter(x => x.role === 'teacher'));
    setClasses(c.data ?? []);
    setSubjects(s.data ?? []);
    setAssignments(as);
    setBlocked(new Set((bl.data ?? []).map(r => `${r.teacher_id}|${r.weekday}|${r.period}`)));
    // الجدول المعتمد الحالي، مربوطًا بالإسنادات
    const g: Record<string, string> = {};
    for (const r of (tt.data ?? []) as Slot[]) {
      const hit = as.find(x => x.teacher_id === r.teacher_id && x.class_id === r.class_id && (!r.subject_id || x.subject_id === r.subject_id));
      if (hit) g[cell(r.class_id, r.weekday, r.period)] = hit.id;
    }
    setDraft(g); setDirty(false);
    setView(v => v.id ? v : {kind: 'class', id: c.data?.[0]?.id ?? ''});
  }
  useEffect(() => { if (ready) load(); }, [ready]);

  const teacherName = useMemo(() => new Map(teachers.map(x => [x.user_id, x.full_name])), [teachers]);
  const className = useMemo(() => new Map(classes.map(x => [x.id, x.name])), [classes]);
  const subjectName = useMemo(() => new Map(subjects.map(x => [x.id, x.name])), [subjects]);
  const byId = useMemo(() => new Map(assignments.map(x => [x.id, x])), [assignments]);

  // من يدرّس في كل خانة (معلم|يوم|حصة -> الفصول)، لكشف تعارض المعلم عند التعديل اليدوي
  const teacherAtAll = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const [k, aid] of Object.entries(draft)) {
      const a = byId.get(aid); if (!a) continue;
      const [, d, p] = k.split('|');
      const key = `${a.teacher_id}|${d}|${p}`;
      m.set(key, [...(m.get(key) ?? []), a.class_id]);
    }
    return m;
  }, [draft, byId]);
  const teacherAt = useMemo(() => new Map([...teacherAtAll].map(([k, v]) => [k, v[0]])), [teacherAtAll]);

  // الفصل الآخر الذي يدرّسه المعلم في هذه الخانة (غير الفصل المعطى)، أو undefined إن كان متفرغًا.
  const clashClass = (teacherId: string, d: number, p: number, exceptClass: string, ignore?: {classId: string; d: number; p: number}) =>
    (teacherAtAll.get(`${teacherId}|${d}|${p}`) ?? []).find(c => c !== exceptClass && !(ignore && ignore.classId === c && ignore.d === d && ignore.p === p));

  // التعارضات الموجودة في المسودة: معلم في فصلين في الوقت نفسه
  const conflicts = useMemo(() => [...teacherAtAll].filter(([, v]) => v.length > 1).map(([k, v]) => {
    const [tid, d, p] = k.split('|');
    return {teacher: tid, d: Number(d), p: Number(p), classes: v};
  }), [teacherAtAll]);

  // نقل حصة: اضغط حصة ثم اضغط الخانة الجديدة. إن كان المعلم مشغولًا في فصل آخر، يُبدَّل الوقتان في ذلك الفصل أيضًا.
  const [moving, setMoving] = useState<{d: number; p: number} | null>(null);
  const [warn, setWarn] = useState('');
  function moveCheck(to: {d: number; p: number}): {why: string; others: string[]} {
    if (!moving) return {why: '', others: []};
    const plan = planSwap(draft, byId, view.id, moving, to, blocked);
    if ('blockedTeacher' in plan) return {why: `${teacherName.get(plan.blockedTeacher)} محجوز ${WEEKDAYS[plan.at.d]}، الحصة ${plan.at.p}`, others: []};
    return {why: '', others: plan.classes.slice(1)};
  }
  function dropAt(to: {d: number; p: number}) {
    if (!moving) return;
    if (moving.d === to.d && moving.p === to.p) { setMoving(null); setWarn(''); return; }
    const {why, others} = moveCheck(to);
    const plan = planSwap(draft, byId, view.id, moving, to, blocked);
    if ('blockedTeacher' in plan) { setWarn(`لا يمكن النقل: ${why}`); return; }
    const swapped = !!draft[cell(view.id, to.d, to.p)];
    setDraft(plan.grid);
    setDirty(true); setMoving(null); setWarn('');
    setMsg((swapped ? 'تم تبديل الحصتين.' : 'تم نقل الحصة.')
      + (others.length ? ` ولمنع التعارض تبدّل الوقتان نفسهما أيضًا في: ${others.map(c => className.get(c)).join('، ')}.` : '')
      + ' اضغط «اعتماد الجدول» للحفظ.');
  }

  const placedCount = useMemo(() => {
    const n = new Map<string, number>();
    for (const aid of Object.values(draft)) n.set(aid, (n.get(aid) ?? 0) + 1);
    return n;
  }, [draft]);

  async function toggleBlock(teacherId: string, d: number, p: number) {
    if (!profile) return;
    const k = `${teacherId}|${d}|${p}`, db = supabase();
    const on = !blocked.has(k);
    const {error} = on
      ? await db.from('teacher_blocked_periods').insert({school_id: profile.school_id, teacher_id: teacherId, weekday: d, period: p})
      : await db.from('teacher_blocked_periods').delete().eq('teacher_id', teacherId).eq('weekday', d).eq('period', p);
    if (error) { setError('تعذر حفظ الحجز'); return; }
    setBlocked(b => { const n = new Set(b); if (on) n.add(k); else n.delete(k); return n; });
  }

  // يحجز كل حصص المعلم الفارغة في يوم (مثل: يدرّس الأولى والثانية فقط، والباقي محجوز)
  async function blockRestOfDay(teacherId: string, d: number) {
    if (!profile) return;
    const rows = PERIODS.map(p => p.n).filter(p => !blocked.has(`${teacherId}|${d}|${p}`) && !teacherAtAll.has(`${teacherId}|${d}|${p}`))
      .map(p => ({school_id: profile.school_id, teacher_id: teacherId, weekday: d, period: p}));
    if (rows.length === 0) return;
    const {error} = await supabase().from('teacher_blocked_periods').insert(rows);
    if (error) { setError('تعذر حفظ الحجز'); return; }
    setBlocked(b => { const n = new Set(b); for (const r of rows) n.add(`${teacherId}|${d}|${r.period}`); return n; });
  }

  async function setWeekly(a: Assignment, value: number) {
    const v = Math.max(0, Math.min(20, Math.round(value || 0)));
    if (v === a.weekly_periods) return;
    setAssignments(xs => xs.map(x => x.id === a.id ? {...x, weekly_periods: v} : x));
    const {error} = await supabase().from('teacher_assignments').update({weekly_periods: v}).eq('id', a.id);
    if (error) setError('تعذر حفظ عدد الحصص');
  }

  function generate() {
    setError(''); setMsg('');
    const active = assignments.filter(a => a.weekly_periods > 0);
    if (active.length === 0) { setError('حدد عدد الحصص الأسبوعية لكل مادة أولًا'); return; }
    setBusy(true);
    setTimeout(() => {
      const r = generateTimetable(active, days, periods, {blocked});
      const g: Record<string, string> = {};
      for (const p of r.placements) {
        const a = byId.get(p.assignment_id)!;
        g[cell(a.class_id, p.weekday, p.period)] = a.id;
      }
      setDraft(g); setDirty(true); setUnplaced(r.unplaced); setBusy(false);
      const missing = Object.values(r.unplaced).reduce((x, y) => x + y, 0);
      setMsg(missing ? `أُنشئ الجدول، وبقيت ${missing} حصة لم يجد لها مكانًا (مبينة بالأحمر بالأسفل). عدّلها يدويًا أو خفف الأنصبة.` : 'أُنشئ الجدول بلا تعارض. راجعه ثم اضغط «اعتماد الجدول».');
    }, 20);
  }

  function setCell(classId: string, d: number, p: number, aid: string) {
    setDraft(g => { const n = {...g}; if (aid) n[cell(classId, d, p)] = aid; else delete n[cell(classId, d, p)]; return n; });
    setDirty(true); setMsg('');
  }


  async function save() {
    setError(''); setMsg(''); setBusy(true);
    const rows = Object.entries(draft).flatMap(([k, aid]) => {
      const a = byId.get(aid); if (!a) return [];
      const [classId, d, p] = k.split('|');
      return [{teacher_id: a.teacher_id, class_id: classId, subject_id: a.subject_id, weekday: Number(d), period: Number(p)}];
    });
    const {error} = await supabase().rpc('save_school_timetable', {p_rows: rows});
    setBusy(false);
    if (error) { setError(`تعذر اعتماد الجدول: ${error.message}`); return; }
    setDirty(false);
    setMsg(`اعتُمد الجدول (${rows.length} حصة). يظهر الآن مباشرة ${girls ? 'لكل معلمة' : 'لكل معلم'} في «جدولي» وشاشة «اليوم».`);
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;

  const cap = capacityProblems(assignments, days, periods);
  const classTotal = (id: string) => assignments.filter(a => a.class_id === id).reduce((x, a) => x + a.weekly_periods, 0);
  const teacherTotal = (id: string) => assignments.filter(a => a.teacher_id === id).reduce((x, a) => x + a.weekly_periods, 0);
  const missingList = assignments.filter(a => (placedCount.get(a.id) ?? 0) < a.weekly_periods);
  const input: React.CSSProperties = {padding: 8, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 15};
  const btn: React.CSSProperties = {minHeight: 44, padding: '0 18px', borderRadius: 12, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer', border: 0};
  const th: React.CSSProperties = {padding: '8px 6px', background: t.soft, fontSize: 14};
  const viewLabel = view.kind === 'class' ? className.get(view.id) : teacherName.get(view.id);
  // مراحل الجدول المعروض: مرحلة الفصل، أو مراحل فصول المعلم
  const allStages = activeStages(bell.settings);
  const stageOf = (classId: string) => stageIndex(allStages, classes.find(c => c.id === classId)?.stage);
  const pickStages = (idx: Set<number>) => idx.size ? allStages.filter((_, i) => idx.has(i)) : allStages;
  const teacherStages = (id: string) => pickStages(new Set(assignments.filter(a => a.teacher_id === id).map(a => stageOf(a.class_id))));
  const viewStages = view.kind === 'class' ? pickStages(new Set([stageOf(view.id)])) : teacherStages(view.id);
  // ورقة طباعة المعلم، من المسودة المعروضة نفسها
  const sheetOf = (x: Member): TeacherWeekSheet => {
    const cells: TeacherWeekSheet['cells'] = {};
    let load = 0;
    WEEKDAYS.forEach((_, di) => PERIODS.forEach(({n}) => {
      const key = `${x.user_id}|${di}|${n}`, ids = teacherAtAll.get(key) ?? [];
      load += ids.length;
      if (ids.length > 1) cells[`${di}-${n}`] = {title: 'تعارض', note: ids.map(c => className.get(c)).join(' + '), kind: 'clash'};
      else if (ids.length) cells[`${di}-${n}`] = {title: className.get(ids[0]) ?? '', note: subjectName.get(byId.get(draft[cell(ids[0], di, n)])?.subject_id ?? '')};
      else if (blocked.has(key)) cells[`${di}-${n}`] = {title: 'محجوز', kind: 'blocked'};
    }));
    const stages = teacherStages(x.user_id);
    return {id: x.user_id, name: x.full_name, cells, load, time: n => periodTime(stages, n)};
  };
  const sheets = view.kind === 'each' ? teachers.map(sheetOf).filter(s => s.load > 0)
    : view.kind === 'teacher' ? teachers.filter(x => x.user_id === view.id).map(sheetOf) : [];
  // الطباعة داخل الضغطة نفسها، لأن سفاري يمنع فتح نافذة الطباعة بعدها
  const printEach = () => { flushSync(() => { setMoving(null); setWarn(''); setView({kind: 'each', id: ''}); }); window.print(); };

  return (
    <main style={{maxWidth: 980, margin: 'auto', padding: 20}}>
      <style>{`.print-only { display: none } @media print { @page { size: A4 landscape; margin: 10mm } .no-print { display: none !important } .print-only { display: block !important } main { max-width: none !important; padding: 0 !important } .timetable-view { margin: 0 !important; padding: 0 !important; box-shadow: none !important; border-radius: 0 !important } table { min-width: 0 !important } * { print-color-adjust: exact; -webkit-print-color-adjust: exact } }`}</style>
      <div className="no-print" style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0, fontSize: 24}}>جدول الحصص المدرسي</h1>
        <p style={{margin: '6px 0 0'}}>حدد عدد حصص كل مادة، ثم أنشئ الجدول تلقائيًا بلا تعارض، وعدّله، واعتمده.</p>
      </div>
      {error && <p role="alert" className="no-print" style={{color: '#a12222'}}>{error}</p>}
      {msg && <p role="status" className="no-print" style={{color: '#1d6f6b', fontWeight: 700}}>{msg}</p>}

      <section className="no-print" style={{...card, marginTop: 18, padding: 16, display: 'grid', gap: 12}}>
        <b>١. عدد الحصص الأسبوعية</b>
        <small style={{color: '#4a6072'}}>الأسبوع فيه {days * periods} حصة لكل فصل ({days} أيام × {periods} حصص). الإسنادات تُضاف من صفحة <Link href="/admin/assignments" style={{color: t.primary}}>توزيع الفصول والمواد</Link>.</small>
        {assignments.length === 0 && <small style={{color: '#a12222'}}>لا توجد إسنادات بعد.</small>}
        {classes.filter(c => assignments.some(a => a.class_id === c.id)).map(c => (
          <details key={c.id} style={{borderTop: '1px solid #e3ebf1', paddingTop: 8}}>
            <summary style={{cursor: 'pointer', fontWeight: 700}}>
              {c.name} <small style={{color: classTotal(c.id) > days * periods ? '#a12222' : '#4a6072', fontWeight: 400}}>({classTotal(c.id)} من {days * periods})</small>
            </summary>
            <div style={{display: 'grid', gap: 6, marginTop: 8}}>
              {assignments.filter(a => a.class_id === c.id).map(a => (
                <label key={a.id} style={{display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between'}}>
                  <span>{subjectName.get(a.subject_id)} — <small>{teacherName.get(a.teacher_id) ?? '؟'}</small></span>
                  <input type="number" min={0} max={20} aria-label={`عدد حصص ${subjectName.get(a.subject_id)} في ${c.name}`} defaultValue={a.weekly_periods}
                    onBlur={e => setWeekly(a, Number(e.target.value))} style={{...input, width: 70, textAlign: 'center'}}/>
                </label>
              ))}
            </div>
          </details>
        ))}
        {(cap.teachers.length > 0 || cap.classes.length > 0) && (
          <p role="alert" style={{color: '#a12222', margin: 0}}>
            {cap.classes.map(x => `${className.get(x.id)}: ${x.n} حصة`).concat(cap.teachers.map(x => `${teacherName.get(x.id)}: ${x.n} حصة`)).join('، ')} — أكثر من {cap.slots} حصة في الأسبوع، فلن تتسع كلها.
          </p>
        )}
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
          <button type="button" disabled={busy} onClick={generate} style={{...btn, background: t.primary, color: 'white'}}>{busy ? 'جارٍ الإنشاء...' : '٢. أنشئ الجدول تلقائيًا'}</button>
          <button type="button" disabled={busy || !dirty || conflicts.length > 0} onClick={save} style={{...btn, background: dirty ? '#1d6f6b' : '#c9d6df', color: 'white'}}>٣. اعتماد الجدول</button>
          {dirty && <button type="button" disabled={busy} onClick={load} style={{...btn, background: 'white', color: t.primary, border: `1px solid ${t.primary}`}}>تراجع عن التعديلات</button>}
        </div>
      </section>

      <section className="timetable-view" style={{...card, marginTop: 18, padding: 12}}>
        <div className="no-print" style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 8}}>
          <select aria-label="عرض حسب" value={view.kind} onChange={e => {
            const kind = e.target.value as typeof view.kind;
            setMoving(null); setWarn('');
            setView({kind, id: kind === 'all' || kind === 'each' ? '' : kind === 'class' ? classes[0]?.id ?? '' : teachers[0]?.user_id ?? ''});
          }} style={input}>
            <option value="class">جدول فصل</option>
            <option value="teacher">{girls ? 'جدول معلمة' : 'جدول معلم'}</option>
            <option value="each">{girls ? 'جداول كل المعلمات (جدول لكل معلمة)' : 'جداول كل المعلمين (جدول لكل معلم)'}</option>
            <option value="all">{girls ? 'الجدول العام (كل المعلمات في ورقة)' : 'الجدول العام (كل المعلمين في ورقة)'}</option>
          </select>
          {(view.kind === 'class' || view.kind === 'teacher') && <select aria-label="اختر" value={view.id} onChange={e => setView(v => ({...v, id: e.target.value}))} style={{...input, flex: 1, minWidth: 160}}>
            {(view.kind === 'class' ? classes.map(c => ({id: c.id, name: c.name})) : teachers.map(x => ({id: x.user_id, name: `${x.full_name} (${teacherTotal(x.user_id)})`})))
              .map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>}
          <button type="button" onClick={() => window.print()} style={{...btn, minHeight: 40, background: view.kind === 'class' ? t.primary : 'white', color: view.kind === 'class' ? 'white' : t.primary, border: `1px solid ${t.primary}`}}>{view.kind === 'class' ? 'طباعة جدول الفصل' : 'طباعة'}</button>
          {view.kind !== 'each' && teacherAtAll.size > 0 && <button type="button" onClick={printEach} style={{...btn, minHeight: 40, background: 'white', color: t.primary, border: `1px solid ${t.primary}`}}>{girls ? 'طباعة جداول كل المعلمات' : 'طباعة جداول كل المعلمين'}</button>}
        </div>
        {view.kind !== 'class' && dirty && <p className="no-print" style={{margin: '0 6px 8px', color: '#a12222', fontWeight: 700}}>في الجدول تعديلات لم تُعتمد بعد. اضغط «اعتماد الجدول» قبل الطباعة.</p>}
        {(view.kind === 'class' || view.kind === 'teacher') && <h2 className="no-print" style={{fontSize: 18, margin: '4px 6px 8px'}}>{viewLabel ?? ''}</h2>}
        {view.kind === 'class' && view.id && <ClassTimetablePrint
          school={profile?.schools?.name ?? ''}
          className={className.get(view.id) ?? ''}
          stage={classes.find(c => c.id === view.id)?.stage}
          girls={!!girls}
          periods={PERIODS.map(p => p.n)}
          cells={Object.fromEntries(WEEKDAYS.flatMap((_, di) => PERIODS.map(p => {
            const a = byId.get(draft[cell(view.id, di, p.n)] ?? '');
            return [`${di}-${p.n}`, a ? {subject: subjectName.get(a.subject_id) ?? '', teacher: teacherName.get(a.teacher_id) ?? ''} : null];
          })))}
        />}
        {view.kind === 'each' && sheets.length === 0 && <p style={{margin: '10px 6px', color: '#4a6072'}}>لا توجد حصص في الجدول بعد. أنشئ الجدول أولًا.</p>}
        {sheets.length > 0 && <TeacherWeekPrint className={view.kind === 'teacher' ? 'print-only' : undefined} sheets={sheets} periods={PERIODS.map(p => p.n)} school={profile?.schools?.name} girls={girls} principal={principal}/>}
        {view.kind === 'teacher' && <p className="no-print" style={{margin: '0 6px 8px', color: '#4a6072', fontSize: 14}}>«حجز» يمنع وضع أي حصة في هذا الوقت عند الإنشاء التلقائي أو النقل. «احجز الفارغ» تحت اليوم يحجز كل الحصص الفارغة فيه.</p>}
        {moving && <p className="no-print" style={{margin: '0 6px 8px', fontWeight: 700}}>اختر الخانة الجديدة. إذا كان {girls ? 'المعلمة مشغولة' : 'المعلم مشغولًا'} في فصل آخر، يُعدَّل الفصل الآخر تلقائيًا. الأحمر وقت محجوز.</p>}
        {warn && <p role="alert" className="no-print" style={{margin: '0 6px 8px', color: '#a12222', fontWeight: 700}}>{warn}</p>}
        {conflicts.length > 0 && (
          <div role="alert" className="no-print" style={{margin: '0 6px 8px', padding: 10, borderRadius: 10, background: '#fde2e2', color: '#a12222'}}>
            <b>تعارضات يجب حلها قبل الاعتماد:</b>
            {conflicts.map(c => <div key={`${c.teacher}${c.d}${c.p}`}>{teacherName.get(c.teacher)}: {c.classes.map(x => className.get(x)).join(' و')} — {WEEKDAYS[c.d]}، الحصة {c.p}</div>)}
          </div>
        )}
        {view.kind === 'all' ? <GeneralTimetable teachers={teachers} classes={classes} teacherAt={teacherAtAll} schoolId={profile!.school_id} school={profile!.schools?.name} girls={girls}/> : view.kind !== 'each' && <div className="no-print" style={{overflowX: 'auto'}}>
          <table style={{borderCollapse: 'separate', borderSpacing: 4, width: '100%', minWidth: 640}}>
            <thead><tr><th style={th}>الحصة</th>{WEEKDAYS.map((d, di) => <th key={d} style={th}>{d}
              {view.kind === 'teacher' && view.id && <button type="button" className="no-print" onClick={() => blockRestOfDay(view.id, di)} title="يحجز كل الحصص الفارغة في هذا اليوم"
                style={{display: 'block', margin: '4px auto 0', border: 0, background: 'none', color: t.primary, cursor: 'pointer', fontFamily: 'inherit', fontSize: 11}}>احجز الفارغ</button>}
            </th>)}</tr></thead>
            <tbody>
              {PERIODS.map(p => (
                <tr key={p.n}>
                  <th scope="row" style={th}>{periodName(p.n)}<br/><small style={{fontWeight: 400, direction: 'ltr', display: 'inline-block'}}>{periodTime(viewStages, p.n)}</small></th>
                  {WEEKDAYS.map((d, di) => {
                    if (view.kind === 'teacher') {
                      const all = teacherAtAll.get(`${view.id}|${di}|${p.n}`) ?? [];
                      if (all.length > 1) return <td key={d} style={{padding: 8, borderRadius: 10, background: '#fde2e2', textAlign: 'center', fontSize: 13, color: '#a12222'}}><b>تعارض</b><br/>{all.map(c => className.get(c)).join(' + ')}</td>;
                      const classId = all[0];
                      const a = classId ? byId.get(draft[cell(classId, di, p.n)]) : undefined;
                      const isBlocked = blocked.has(`${view.id}|${di}|${p.n}`);
                      return <td key={d} style={{padding: 8, borderRadius: 10, background: a ? t.soft : isBlocked ? '#e9e9e9' : '#f6f8fa', textAlign: 'center', fontSize: 14}}>
                        {a ? <TimetableSlotLabel label={{className: className.get(a.class_id) ?? '', subjectName: subjectName.get(a.subject_id) ?? ''}} blocked={isBlocked}/>
                          : isBlocked ? <><TimetableSlotLabel label={null} blocked/><br/><button type="button" className="no-print" onClick={() => toggleBlock(view.id, di, p.n)} style={{border: 0, background: 'none', color: t.primary, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12}}>إلغاء الحجز</button></>
                          : <><TimetableSlotLabel label={null}/><br/><button type="button" className="no-print" onClick={() => toggleBlock(view.id, di, p.n)} style={{border: 0, background: 'none', color: '#666', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12}}>حجز</button></>}
                      </td>;
                    }
                    const cur = draft[cell(view.id, di, p.n)] ?? '';
                    const curA = byId.get(cur);
                    const options = assignments.filter(a => a.class_id === view.id);
                    const ownClash = curA ? clashClass(curA.teacher_id, di, p.n, view.id) : undefined;
                    const isSrc = moving?.d === di && moving?.p === p.n;
                    const {why, others} = moving && !isSrc ? moveCheck({d: di, p: p.n}) : {why: '', others: []};
                    const bg = isSrc ? '#ffe9a8' : moving ? (why ? '#fde2e2' : '#dff5e6') : ownClash ? '#fde2e2' : cur ? t.soft : 'white';
                    return (
                      <td key={d} style={{verticalAlign: 'top'}}>
                        <div style={{borderRadius: 10, border: `1.5px solid ${ownClash || (moving && why) ? '#a12222' : moving && !isSrc ? '#1d6f6b' : '#b9cbd8'}`, background: bg, padding: 4}}>
                          {moving ? (
                            <button type="button" onClick={() => dropAt({d: di, p: p.n})} title={why || 'متاح'}
                              style={{width: '100%', minHeight: 48, border: 0, background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, textAlign: 'center'}}>
                              {curA ? <><b>{subjectName.get(curA.subject_id)}</b><br/>{teacherName.get(curA.teacher_id)}</> : '—'}
                              <br/><small style={{color: why ? '#a12222' : '#1d6f6b', fontWeight: 700}}>{isSrc ? 'إلغاء النقل' : why ? `✕ ${why}` : `${curA ? '✓ تبديل' : '✓ متاح'}${others.length ? ` (مع ${others.length === 1 ? 'فصل آخر' : others.length === 2 ? 'فصلين' : `${others.length} فصول`})` : ''}`}</small>
                            </button>
                          ) : (
                            <>
                              <div className="print-only" style={{minHeight: 44, textAlign: 'center', fontSize: 13}}>{curA ? <><b>{subjectName.get(curA.subject_id)}</b><br/><small>{teacherName.get(curA.teacher_id)}</small></> : '—'}</div>
                              <select className="no-print" aria-label={`${d} الحصة ${p.n}`} value={cur} onChange={e => {
                                const a = byId.get(e.target.value);
                                const c = a && clashClass(a.teacher_id, di, p.n, view.id);
                                if (a && blocked.has(`${a.teacher_id}|${di}|${p.n}`)) setWarn(`تنبيه: هذه الحصة محجوزة لـ${teacherName.get(a.teacher_id)}.`);
                                else if (c) { setWarn(`تنبيه: ${teacherName.get(a!.teacher_id)} عنده حصة في ${className.get(c)} في الوقت نفسه (${d}، الحصة ${p.n}).`); }
                                else setWarn('');
                                setCell(view.id, di, p.n, e.target.value);
                              }}
                                style={{width: '100%', minHeight: 40, borderRadius: 8, border: 0, background: 'transparent', fontFamily: 'inherit', fontSize: 13}}>
                                <option value="">—</option>
                                {options.map(a => {
                                  const c = a.id === cur ? undefined : clashClass(a.teacher_id, di, p.n, view.id);
                                  const b = a.id !== cur && blocked.has(`${a.teacher_id}|${di}|${p.n}`);
                                  return <option key={a.id} value={a.id}>{subjectName.get(a.subject_id)} — {teacherName.get(a.teacher_id)}{b ? ' (محجوز)' : c ? ` (مشغول في ${className.get(c)})` : ''}</option>;
                                })}
                              </select>
                              {ownClash && <small style={{display: 'block', color: '#a12222', fontWeight: 700}}>تعارض: {teacherName.get(curA!.teacher_id)} في {className.get(ownClash)}</small>}
                              {curA && <button type="button" className="no-print" onClick={() => { setMoving({d: di, p: p.n}); setWarn(''); setMsg(''); }}
                                style={{border: 0, background: 'none', color: t.primary, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 700}}>نقل ↔</button>}
                            </>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>}
      </section>

      {missingList.length > 0 && Object.keys(draft).length > 0 && (
        <section className="no-print" style={{...card, marginTop: 18, padding: 16}}>
          <b style={{color: '#a12222'}}>حصص لم تُوضع بعد</b>
          <ul style={{margin: '8px 0 0', paddingInlineStart: 20}}>
            {missingList.map(a => <li key={a.id}>{className.get(a.class_id)} — {subjectName.get(a.subject_id)} ({teacherName.get(a.teacher_id)}): {a.weekly_periods - (placedCount.get(a.id) ?? 0)}{unplaced[a.id] ? ' (لم يجد لها مكانًا)' : ''}</li>)}
          </ul>
        </section>
      )}

      <Link href="/admin" className="no-print" style={{display: 'block', marginTop: 24, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى قسم الإدارة</Link>
    </main>
  );
}
