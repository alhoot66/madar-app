'use client';
import {Suspense, useEffect, useMemo, useState} from 'react';
import {useSearchParams} from 'next/navigation';
import {supabase} from '../../../lib/supabase';
import {fetchAll} from '../../../lib/fetch-all';
import {repeatedAbsence, STREAK_LIMIT, MONTH_LIMIT} from '../../../lib/alerts';
import {todayLocal, daysAgo, weekStart, monthStart, formatDay, STATUS_LABEL, dayStartIso, nextDayStartIso, localDay} from '../../../lib/dates';
import {downloadCsv} from '../../../lib/csv';
import {PrincipalShell, PrintHeader, Signatures, cardStyle, cellStyle, tableStyle, btnStyle, inputStyle} from '../../_components/PrincipalShell';
import type {Theme} from '../../../lib/theme';
import {Behavior, type BehaviorTab} from '../../_components/Behavior';
import {QuickRecord} from '../../_components/QuickRecord';

type Klass = {id: string; name: string; stage: string | null};
type Student = {id: string; full_name: string; class_id: string};
type Att = {student_id: string; day: string; status: string; reason?: string | null};
type Beh = {id: string; student_id: string; category: string; points: number; notes: string | null; recorded_by: string; created_at: string};

export default function FollowupPage() {
  return <PrincipalShell title="السلوك والمواظبة">{({profile, theme, girls}) => <Suspense fallback={null}><Sections theme={theme} schoolId={profile.school_id} school={profile.schools?.name} girls={girls} isAdmin={profile.role === 'admin'}/></Suspense>}</PrincipalShell>;
}

// قسمان: «السلوك والمخالفات» (كما في نسخة مدار السابقة) و«الغياب والمواظبة» (متابعة الحضور والتنبيهات).
function Sections({theme: t, schoolId, school, girls, isAdmin}: {theme: Theme; schoolId: string; school?: string | null; girls: boolean; isAdmin: boolean}) {
  const [view, setView] = useState<'behavior' | 'attendance'>('behavior');
  const [tab, setTab] = useState<BehaviorTab>('home');
  const [student, setStudent] = useState('');
  // روابط مباشرة: ?view=attendance للغياب، و?view=cases لحالات الموجه، و?student= لسجل طالب.
  const query = useSearchParams();
  const wantView = query.get('view'), wantStudent = query.get('student');
  useEffect(() => {
    setView(wantView === 'attendance' ? 'attendance' : 'behavior');
    setStudent(wantStudent ?? '');
    setTab(wantStudent ? 'record' : wantView === 'cases' ? 'cases' : 'home');
  }, [wantView, wantStudent]);
  const big = (k: typeof view, label: string) => (
    <button type="button" onClick={() => setView(k)} style={{flex: 1, minHeight: 48, borderRadius: 14, border: `1.5px solid ${t.primary}`, background: view === k ? t.primary : 'white', color: view === k ? 'white' : t.primary, fontFamily: 'inherit', fontWeight: 700, fontSize: 16, cursor: 'pointer'}}>{label}</button>
  );
  return <>
    <div className="no-print"><QuickRecord schoolId={schoolId} girls={girls}/></div>
    <div className="no-print" style={{display: 'flex', gap: 10, marginTop: 16}}>
      {big('behavior', 'السلوك والمخالفات')}
      {big('attendance', 'الغياب والمواظبة')}
    </div>
    {view === 'behavior' ? <Behavior key={student} studentId={student} theme={t} schoolId={schoolId} school={school} girls={girls} isAdmin={isAdmin} tab={tab} setTab={setTab} notes={<Followup only="behavior" theme={t} school={school} girls={girls}/>}/> : <Followup only="attendance" theme={t} school={school} girls={girls}/>}
  </>;
}

// only: «behavior» ملاحظات سلوك المعلمين، و«attendance» الغياب والتأخر.
function Followup({theme: t, school, girls, only}: {only: 'behavior' | 'attendance'; girls: boolean; theme: Theme; school?: string | null}) {
  const today = todayLocal();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [classId, setClassId] = useState('');
  const [classes, setClasses] = useState<Klass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [att, setAtt] = useState<Att[]>([]);
  const [recent, setRecent] = useState<Att[]>([]);
  const [beh, setBeh] = useState<Beh[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // الفصول والطلاب والأسماء وغياب آخر ٣٥ يومًا (للتنبيه المتكرر): مرة واحدة.
  useEffect(() => {
    (async () => {
      const db = supabase();
      try {
        const [c, s, p, r] = await Promise.all([
          db.from('classes').select('id,name,stage').order('stage').order('name'),
          fetchAll<Student>((a, b) => db.from('students').select('id,full_name,class_id').order('full_name').range(a, b)),
          db.from('profiles').select('user_id,full_name'),
          fetchAll<Att>((a, b) => db.from('attendance').select('student_id,day,status').gte('day', daysAgo(35)).lte('day', today).range(a, b)),
        ]);
        if (c.error) throw new Error(c.error.message);
        setClasses((c.data ?? []) as Klass[]);
        setStudents(s);
        setNames(new Map((p.data ?? []).map(x => [x.user_id as string, x.full_name as string])));
        setRecent(r);
      } catch { setError('تعذر تحميل البيانات. تأكد من تنفيذ ملف 020_principal_followup.sql في Supabase.'); }
    })();
  }, [today]);

  // الغياب والسلوك في الفترة المختارة.
  useEffect(() => {
    if (!from || !to || from > to) return;
    // نتجاهل نتيجة طلب قديم إن غيّر المستخدم الفترة قبل وصولها.
    let current = true;
    setLoading(true);
    (async () => {
      const db = supabase();
      try {
        const [a, b] = await Promise.all([
          fetchAll<Att>((x, y) => db.from('attendance').select('*').gte('day', from).lte('day', to).neq('status', 'present').order('day', {ascending: false}).range(x, y)),
          fetchAll<Beh>((x, y) => db.from('behavior').select('id,student_id,category,points,notes,recorded_by,created_at').gte('created_at', dayStartIso(from)).lt('created_at', nextDayStartIso(to)).order('created_at', {ascending: false}).range(x, y)),
        ]);
        if (current) { setAtt(a); setBeh(b); }
      } catch { if (current) setError('تعذر تحميل الغياب والسلوك.'); }
      if (current) setLoading(false);
    })();
    return () => { current = false; };
  }, [from, to]);

  const studentById = useMemo(() => new Map(students.map(s => [s.id, s])), [students]);
  const className = useMemo(() => new Map(classes.map(c => [c.id, c.name])), [classes]);
  const inClass = (sid: string) => { const s = studentById.get(sid); return !!s && (!classId || s.class_id === classId); };

  const attRows = att.filter(r => inClass(r.student_id));
  const byClass = useMemo(() => {
    const m = new Map<string, {absent: number; late: number; excused: number}>();
    for (const r of attRows) {
      const cid = studentById.get(r.student_id)!.class_id;
      const x = m.get(cid) ?? {absent: 0, late: 0, excused: 0};
      if (r.status === 'absent') x.absent++; else if (r.status === 'late') x.late++; else if (r.status === 'excused') x.excused++;
      m.set(cid, x);
    }
    return classes.filter(c => m.has(c.id)).map(c => ({klass: c, ...m.get(c.id)!}));
  }, [attRows, classes, studentById]);

  const flags = useMemo(() => {
    const absent = recent.filter(r => r.status === 'absent');
    const recordedToday = new Set(recent.filter(r => r.day === today).map(r => r.student_id));
    return repeatedAbsence(absent, recordedToday, today).filter(f => inClass(f.studentId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recent, today, classId, studentById]);

  const behRows = beh.filter(r => inClass(r.student_id));
  const sName = (id: string) => studentById.get(id)?.full_name ?? '—';
  const cName = (id: string) => className.get(studentById.get(id)?.class_id ?? '') ?? '—';
  const period = from === to ? formatDay(from) : `من ${from} إلى ${to}`;

  function csv() {
    downloadCsv(`madar-${only}-${from}_${to}.csv`, [
      ['النوع', 'التاريخ', 'الطالب', 'الفصل', 'الحالة/التصنيف', 'النقاط', 'ملاحظة', 'المسجِّل'],
      ...(only === 'attendance' ? attRows : []).map(r => ['مواظبة', r.day, sName(r.student_id), cName(r.student_id), STATUS_LABEL[r.status] ?? r.status, '', r.reason ?? '', '']),
      ...(only === 'behavior' ? behRows : []).map(r => ['سلوك', localDay(r.created_at), sName(r.student_id), cName(r.student_id), r.category === 'positive' ? 'إيجابي' : 'سلبي', r.points, r.notes ?? '', names.get(r.recorded_by) ?? '']),
      ...(only === 'attendance' ? flags : []).map(f => ['غياب متكرر', today, sName(f.studentId), cName(f.studentId), `متتالي ${f.streak} / الشهر ${f.month}`, '', '', '']),
    ]);
  }

  const quick = (a: string, b: string, label: string) => (
    <button type="button" onClick={() => { setFrom(a); setTo(b); }} style={{...btnStyle(t, from === a && to === b), minHeight: 36}}>{label}</button>
  );
  const statusColor: Record<string, string> = {absent: '#a12222', late: '#b26a00', excused: '#4a6072'};

  return <>
    <div className="no-print" style={{...cardStyle, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'end'}}>
      <label>الفصل<br/><select value={classId} onChange={e => setClassId(e.target.value)} style={inputStyle}>
        <option value="">كل الفصول</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>من<br/><input type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} style={inputStyle}/></label>
      <label>إلى<br/><input type="date" value={to} min={from} onChange={e => setTo(e.target.value)} style={inputStyle}/></label>
      {quick(today, today, 'اليوم')}{quick(weekStart(), today, 'هذا الأسبوع')}{quick(monthStart(), today, 'هذا الشهر')}
      <span style={{flex: 1}}/>
      <button type="button" onClick={() => window.print()} style={btnStyle(t, true)}>طباعة</button>
      <button type="button" onClick={csv} style={btnStyle(t)}>تنزيل CSV</button>
    </div>
    {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
    <PrintHeader school={school} title={only === 'behavior' ? 'ملاحظات السلوك' : 'الغياب والمواظبة'} subtitle={`${period}${classId ? ` — ${className.get(classId)}` : ''}`}/>

    {only === 'attendance' && <>
    <section style={cardStyle}>
      <h2 style={{marginTop: 0, fontSize: 18}}>الغياب والتأخر حسب الفصل <small style={{color: '#4a6072', fontWeight: 400}}>({period})</small></h2>
      {loading ? <p>جارٍ التحميل...</p> : byClass.length === 0 ? <p style={{color: '#4a6072'}}>لا غياب ولا تأخر مسجّل في هذه الفترة.</p> :
        <table style={tableStyle}>
          <thead><tr><th style={cellStyle}>الفصل</th><th style={cellStyle}>غائب</th><th style={cellStyle}>متأخر</th><th style={cellStyle}>بعذر</th><th style={cellStyle}>الطلاب</th></tr></thead>
          <tbody>{byClass.map(({klass, absent, late, excused}) => (
            <tr key={klass.id}>
              <td style={cellStyle}><b>{klass.name}</b></td>
              <td style={{...cellStyle, color: '#a12222', fontWeight: 700}}>{absent}</td>
              <td style={{...cellStyle, color: '#b26a00', fontWeight: 700}}>{late}</td>
              <td style={cellStyle}>{excused}</td>
              <td style={cellStyle}>{attRows.filter(r => studentById.get(r.student_id)?.class_id === klass.id).map((r, i) => (
                <span key={i} style={{display: 'inline-block', margin: '2px 4px', color: statusColor[r.status]}}>
                  {sName(r.student_id)} <small>({STATUS_LABEL[r.status] ?? r.status}{from !== to ? ` ${r.day.slice(5)}` : ''}{r.reason ? ` — ${r.reason}` : ''})</small>
                </span>))}</td>
            </tr>))}</tbody>
        </table>}
    </section>

    <section style={cardStyle}>
      <h2 style={{marginTop: 0, fontSize: 18}}>تنبيه الغياب المتكرر</h2>
      <small style={{color: '#4a6072'}}>من غاب {STREAK_LIMIT} أيام دراسية متتالية (الأحد–الخميس) حتى اليوم، أو {MONTH_LIMIT} أيام أو أكثر هذا الشهر.</small>
      {flags.length === 0 ? <p style={{color: '#1f6b45'}}>لا يوجد طلاب بغياب متكرر.</p> :
        <table style={{...tableStyle, marginTop: 10}}>
          <thead><tr><th style={cellStyle}>الطالب</th><th style={cellStyle}>الفصل</th><th style={cellStyle}>أيام متتالية</th><th style={cellStyle}>غياب هذا الشهر</th></tr></thead>
          <tbody>{flags.map(f => (
            <tr key={f.studentId}><td style={cellStyle}><b>{sName(f.studentId)}</b></td><td style={cellStyle}>{cName(f.studentId)}</td>
              <td style={{...cellStyle, color: f.streak >= STREAK_LIMIT ? '#a12222' : undefined, fontWeight: 700}}>{f.streak}</td>
              <td style={{...cellStyle, color: f.month >= MONTH_LIMIT ? '#a12222' : undefined, fontWeight: 700}}>{f.month}</td></tr>))}</tbody>
        </table>}
    </section>
    </>}

    {only === 'behavior' &&
    <section style={cardStyle}>
      <h2 style={{marginTop: 0, fontSize: 18}}>ملاحظات السلوك <small style={{color: '#4a6072', fontWeight: 400}}>({period})</small></h2>
      {loading ? <p>جارٍ التحميل...</p> : behRows.length === 0 ? <p style={{color: '#4a6072'}}>لا ملاحظات سلوك في هذه الفترة.</p> :
        <table style={tableStyle}>
          <thead><tr><th style={cellStyle}>التاريخ</th><th style={cellStyle}>الطالب</th><th style={cellStyle}>الفصل</th><th style={cellStyle}>التصنيف</th><th style={cellStyle}>النقاط</th><th style={cellStyle}>الملاحظة</th><th style={cellStyle}>المسجِّل</th></tr></thead>
          <tbody>{behRows.slice(0, 300).map(r => (
            <tr key={r.id}>
              <td style={cellStyle}>{new Date(r.created_at).toLocaleDateString('ar-SA')}</td>
              <td style={cellStyle}>{sName(r.student_id)}</td><td style={cellStyle}>{cName(r.student_id)}</td>
              <td style={{...cellStyle, color: r.category === 'positive' ? '#1f6b45' : '#a12222', fontWeight: 700}}>{r.category === 'positive' ? 'إيجابي' : 'سلبي'}</td>
              <td style={cellStyle}>{r.points}</td><td style={cellStyle}>{r.notes ?? ''}</td><td style={cellStyle}>{names.get(r.recorded_by) ?? ''}</td>
            </tr>))}</tbody>
        </table>}
      {behRows.length > 300 && <small className="no-print">يظهر أحدث 300 ملاحظة. نزّل CSV للقائمة كاملة.</small>}
    </section>}
    <Signatures girls={girls} who={['deputy', 'admin']}/>
  </>;
}
