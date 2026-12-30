'use client';
import {useEffect, useMemo, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {fetchAll} from '../../../lib/fetch-all';
import {monthLocal, monthEnd, schoolDaysBetween, todayLocal, dayStartIso, nextDayStartIso} from '../../../lib/dates';
import {downloadCsv} from '../../../lib/csv';
import {roleLabel} from '../../../lib/roles';
import {PrincipalShell, PrintHeader, Signatures, cardStyle, cellStyle, tableStyle, btnStyle, inputStyle} from '../../_components/PrincipalShell';
import {SignBar, useSheetSignature} from '../../_components/SignSheet';
import {usePrincipalName} from '../../_components/PrincipalName';
import {AttendanceAnalysis} from '../../_components/AttendanceAnalysis';
import type {Theme} from '../../../lib/theme';

type Klass = {id: string; name: string; stage: string | null};
type Student = {id: string; full_name: string; class_id: string};
type Att = {student_id: string; status: string; day: string};
type Beh = {student_id: string; category: string; points: number};
type Member = {user_id: string; full_name: string; role: string; active: boolean};
type Assign = {teacher_id: string; class_id: string; subject_id: string};
type Kind = 'roster' | 'attendance' | 'behavior' | 'staff';

const KINDS: {value: Kind; label: string}[] = [
  {value: 'roster', label: 'كشوف أسماء الفصول'},
  {value: 'attendance', label: 'ملخص الحضور الشهري'},
  {value: 'behavior', label: 'ملخص السلوك'},
  {value: 'staff', label: 'المنسوبون وإسناد الفصول'},
];

export default function ReportsPage() {
  return <PrincipalShell title="التقارير والطباعة">{({profile, theme, girls}) => <Reports theme={theme} school={profile.schools?.name} girls={girls} isPrincipal={profile.role === 'admin'}/>}</PrincipalShell>;
}

function Reports({theme: t, school, girls, isPrincipal}: {theme: Theme; school?: string | null; girls: boolean; isPrincipal: boolean}) {
  const [kind, setKind] = useState<Kind>('roster');
  const [classId, setClassId] = useState('');
  const [month, setMonth] = useState(monthLocal());
  const [classes, setClasses] = useState<Klass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [att, setAtt] = useState<Att[]>([]);
  const [beh, setBeh] = useState<Beh[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [assigns, setAssigns] = useState<Assign[]>([]);
  const [subjects, setSubjects] = useState<Map<string, string>>(new Map());
  const [loadedFor, setLoadedFor] = useState(''); // التقرير والشهر اللذان تخصهما البيانات المعروضة
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      const db = supabase();
      try {
        const [c, s, p, a, sub] = await Promise.all([
          db.from('classes').select('id,name,stage').order('stage').order('name'),
          fetchAll<Student>((x, y) => db.from('students').select('id,full_name,class_id').order('full_name').range(x, y)),
          db.from('profiles').select('user_id,full_name,role,active').order('full_name'),
          db.from('teacher_assignments').select('teacher_id,class_id,subject_id'),
          db.from('subjects').select('id,name'),
        ]);
        if (c.error) throw new Error(c.error.message);
        setClasses((c.data ?? []) as Klass[]); setStudents(s);
        setMembers((p.data ?? []) as Member[]); setAssigns((a.data ?? []) as Assign[]);
        setSubjects(new Map((sub.data ?? []).map(x => [x.id as string, x.name as string])));
      } catch { setError('تعذر تحميل البيانات.'); }
    })();
  }, []);

  // بيانات الشهر للحضور والسلوك.
  useEffect(() => {
    if (kind !== 'attendance' && kind !== 'behavior') return;
    const from = `${month}-01`, to = monthEnd(month);
    let current = true; // نتجاهل نتيجة طلب قديم إن تغيّر الشهر أو التقرير قبل وصولها
    setLoading(true);
    (async () => {
      const db = supabase();
      try {
        if (kind === 'attendance') { const r = await fetchAll<Att>((x, y) => db.from('attendance').select('student_id,status,day').gte('day', from).lte('day', to).range(x, y)); if (current) { setAtt(r); setLoadedFor(`${kind}:${month}`); } }
        else { const r = await fetchAll<Beh>((x, y) => db.from('behavior').select('student_id,category,points').gte('created_at', dayStartIso(from)).lt('created_at', nextDayStartIso(to)).range(x, y)); if (current) { setBeh(r); setLoadedFor(`${kind}:${month}`); } }
      } catch { if (current) setError('تعذر تحميل بيانات الشهر.'); }
      if (current) setLoading(false);
    })();
    return () => { current = false; };
  }, [kind, month]);

  const shown = classId ? classes.filter(c => c.id === classId) : classes;
  const studentsOf = (cid: string) => students.filter(s => s.class_id === cid);
  const className = useMemo(() => new Map(classes.map(c => [c.id, c.name])), [classes]);
  const classOf = useMemo(() => new Map(students.map(s => [s.id, s.class_id])), [students]);
  const roleWord = (r: string) => roleLabel(r, girls);
  const lastDay = month === monthLocal() ? todayLocal() : monthEnd(month);
  const schoolDays = schoolDaysBetween(`${month}-01`, lastDay < `${month}-01` ? `${month}-01` : lastDay);

  // تجميع الحضور والسلوك لكل طالب.
  const attByStudent = useMemo(() => {
    const m = new Map<string, {present: number; absent: number; late: number; excused: number}>();
    for (const r of att) {
      const x = m.get(r.student_id) ?? {present: 0, absent: 0, late: 0, excused: 0};
      if (r.status in x) x[r.status as keyof typeof x]++;
      m.set(r.student_id, x);
    }
    return m;
  }, [att]);
  const behByStudent = useMemo(() => {
    const m = new Map<string, {pos: number; neg: number; points: number}>();
    for (const r of beh) {
      const x = m.get(r.student_id) ?? {pos: 0, neg: 0, points: 0};
      if (r.category === 'positive') x.pos++; else x.neg++;
      x.points += Number(r.points) || 0;
      m.set(r.student_id, x);
    }
    return m;
  }, [beh]);
  const sumClass = <T extends Record<string, number>>(cid: string, map: Map<string, T>, zero: T): T => {
    const out = {...zero};
    for (const s of studentsOf(cid)) { const v = map.get(s.id); if (v) for (const k in v) (out as Record<string, number>)[k] += v[k]; }
    return out;
  };
  const zeroAtt = {present: 0, absent: 0, late: 0, excused: 0};
  const zeroBeh = {pos: 0, neg: 0, points: 0};
  const rate = (a: typeof zeroAtt) => { const total = a.present + a.absent + a.late + a.excused; return total ? `${Math.round(((a.present + a.late) / total) * 100)}%` : '—'; };

  const attRows = () => {
    const days = new Map<string, Set<string>>();
    for (const r of att) { const c = classOf.get(r.student_id); if (c) days.set(c, (days.get(c) ?? new Set()).add(r.day)); }
    return classes.map(c => { const a = sumClass(c.id, attByStudent, zeroAtt); return {id: c.id, name: c.name, students: studentsOf(c.id).length, ...a, total: a.present + a.absent + a.late + a.excused, days: days.get(c.id)?.size ?? 0}; });
  };

  const staff = members.filter(m => m.active !== false);
  const assignText = (uid: string) => assigns.filter(a => a.teacher_id === uid).map(a => `${className.get(a.class_id) ?? '?'} — ${subjects.get(a.subject_id) ?? '?'}`);

  /** جدول التقرير المعروض كما يُنزَّل ويُعتمد. */
  function sheetRows(): (string | number)[][] {
    if (kind === 'roster') return [['الفصل', 'م', 'اسم الطالب'], ...shown.flatMap(c => studentsOf(c.id).map((s, i) => [c.name, i + 1, s.full_name]))];
    if (kind === 'attendance') return classId
      ? [['م', 'الطالب', 'حاضر', 'غائب', 'متأخر', 'بعذر', 'نسبة الحضور'], ...studentsOf(classId).map((s, i) => { const a = attByStudent.get(s.id) ?? zeroAtt; return [i + 1, s.full_name, a.present, a.absent, a.late, a.excused, rate(a)]; })]
      : [['الفصل', 'عدد الطلاب', 'حاضر', 'غائب', 'متأخر', 'بعذر', 'نسبة الحضور'], ...shown.map(c => { const a = sumClass(c.id, attByStudent, zeroAtt); return [c.name, studentsOf(c.id).length, a.present, a.absent, a.late, a.excused, rate(a)]; })];
    if (kind === 'behavior') return classId
      ? [['م', 'الطالب', 'إيجابي', 'سلبي', 'مجموع النقاط'], ...studentsOf(classId).map((s, i) => { const b = behByStudent.get(s.id) ?? zeroBeh; return [i + 1, s.full_name, b.pos, b.neg, b.points]; })]
      : [['الفصل', 'إيجابي', 'سلبي', 'مجموع النقاط'], ...shown.map(c => { const b = sumClass(c.id, behByStudent, zeroBeh); return [c.name, b.pos, b.neg, b.points]; })];
    return [['م', 'الاسم', 'الدور', 'الفصول والمواد'], ...staff.map((m, i) => [i + 1, m.full_name, roleWord(m.role), assignText(m.user_id).join(' | ')])];
  }
  const csv = () => downloadCsv(`madar-${kind}${kind === 'attendance' || kind === 'behavior' ? `-${month}` : ''}.csv`, sheetRows());

  const monthLabel = new Date(`${month}-15T12:00:00`).toLocaleDateString('ar-SA', {month: 'long', year: 'numeric', calendar: 'gregory'});
  const th = (s: string) => <th style={cellStyle}>{s}</th>;
  const kindLabel = KINDS.find(k => k.value === kind)!.label;

  // اعتماد المدير: يرتبط بما يظهر في الورقة نفسها، فأي تغيّر في الأرقام أو الأسماء يحتاج اعتمادًا جديدًا.
  const monthly = kind === 'attendance' || kind === 'behavior';
  const principalName = usePrincipalName();
  const sheetTitle = `${kindLabel}${kind !== 'staff' ? ` — ${classId ? className.get(classId) : 'كل الفصول'}` : ''}${monthly ? ` — ${monthLabel}` : ''}`;
  const sheetReady = !error && classes.length > 0 && (!monthly || (!loading && loadedFor === `${kind}:${month}`));
  const s = useSheetSignature(isPrincipal, sheetReady ? {
    key: ['report', kind, kind !== 'staff' && classId ? classId : 'all', monthly ? month : ''].join(':'), title: sheetTitle,
    content: [school ?? '', principalName, kind === 'attendance' ? schoolDays : '', sheetRows()],
  } : null);

  return <>
    <div className="no-print" style={{...cardStyle, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'end'}}>
      <label>التقرير<br/><select value={kind} onChange={e => setKind(e.target.value as Kind)} style={inputStyle}>{KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}</select></label>
      {kind !== 'staff' && <label>الفصل<br/><select value={classId} onChange={e => setClassId(e.target.value)} style={inputStyle}><option value="">كل الفصول</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      {(kind === 'attendance' || kind === 'behavior') && <label>الشهر<br/><input type="month" value={month} max={monthLocal()} onChange={e => e.target.value && setMonth(e.target.value)} style={inputStyle}/></label>}
      <span style={{flex: 1}}/>
      <button type="button" disabled={loading} onClick={() => window.print()} style={{...btnStyle(t, true), opacity: loading ? .5 : 1}}>طباعة</button>
      <button type="button" onClick={csv} style={btnStyle(t)}>تنزيل CSV</button>
      {kind === 'attendance' && !classId && !loading && att.length > 0 && <button type="button" onClick={() => document.getElementById('attendance-analysis')?.scrollIntoView({behavior: 'smooth'})} style={btnStyle(t)}>تحليل الحضور</button>}
    </div>
    {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}

    <SignBar s={s} theme={t}/>

    {kind === 'roster' && shown.map((c, ci) => (
      <section key={c.id} style={cardStyle} className={ci > 0 ? 'page-break' : undefined}>
        <PrintHeader school={school} title={`كشف أسماء طلاب ${c.name}`}/>
        <h2 className="no-print" style={{marginTop: 0, fontSize: 18}}>{c.name} <small style={{color: '#4a6072', fontWeight: 400}}>({studentsOf(c.id).length} طالب)</small></h2>
        <table style={tableStyle}>
          <thead><tr>{th('م')}{th('اسم الطالب')}<th style={{...cellStyle, width: '35%'}}>ملاحظات</th></tr></thead>
          <tbody>{studentsOf(c.id).map((s, i) => <tr key={s.id}><td style={{...cellStyle, width: 40}}>{i + 1}</td><td style={cellStyle}>{s.full_name}</td><td style={cellStyle}/></tr>)}</tbody>
        </table>
        <Signatures girls={girls} sig={s.sig}/>
      </section>
    ))}

    {(kind === 'attendance' || kind === 'behavior') && <section className="month-summary" style={{...cardStyle, overflowX: 'auto'}}>
      <style>{'@media print{.month-summary{overflow:visible!important}}'}</style>
      <PrintHeader school={school} title={`${kindLabel}${classId ? ` — ${className.get(classId)}` : ''}`} subtitle={`شهر ${monthLabel}${kind === 'attendance' ? ` · الأيام الدراسية حتى الآن: ${schoolDays}` : ''}`}/>
      <h2 className="no-print" style={{marginTop: 0, fontSize: 18}}>{kindLabel} — {monthLabel}</h2>
      {loading ? <p>جارٍ التحميل...</p> : kind === 'attendance' ? (
        <table style={tableStyle}>
          {classId ? <>
            <thead><tr>{th('م')}{th('الطالب')}{th('حاضر')}{th('غائب')}{th('متأخر')}{th('بعذر')}{th('نسبة الحضور')}</tr></thead>
            <tbody>{studentsOf(classId).map((s, i) => { const a = attByStudent.get(s.id) ?? zeroAtt; return (
              <tr key={s.id}><td style={cellStyle}>{i + 1}</td><td style={cellStyle}>{s.full_name}</td><td style={cellStyle}>{a.present}</td><td style={{...cellStyle, color: a.absent ? '#a12222' : undefined, fontWeight: a.absent ? 700 : 400}}>{a.absent}</td><td style={cellStyle}>{a.late}</td><td style={cellStyle}>{a.excused}</td><td style={cellStyle}>{rate(a)}</td></tr>); })}</tbody>
          </> : <>
            <thead><tr>{th('الفصل')}{th('عدد الطلاب')}{th('حاضر')}{th('غائب')}{th('متأخر')}{th('بعذر')}{th('نسبة الحضور')}</tr></thead>
            <tbody>{shown.map(c => { const a = sumClass(c.id, attByStudent, zeroAtt); return (
              <tr key={c.id}><td style={cellStyle}><b>{c.name}</b></td><td style={cellStyle}>{studentsOf(c.id).length}</td><td style={cellStyle}>{a.present}</td><td style={{...cellStyle, color: '#a12222', fontWeight: 700}}>{a.absent}</td><td style={cellStyle}>{a.late}</td><td style={cellStyle}>{a.excused}</td><td style={cellStyle}>{rate(a)}</td></tr>); })}</tbody>
          </>}
        </table>
      ) : (
        <table style={tableStyle}>
          {classId ? <>
            <thead><tr>{th('م')}{th('الطالب')}{th('إيجابي')}{th('سلبي')}{th('مجموع النقاط')}</tr></thead>
            <tbody>{studentsOf(classId).map((s, i) => { const b = behByStudent.get(s.id) ?? zeroBeh; return (
              <tr key={s.id}><td style={cellStyle}>{i + 1}</td><td style={cellStyle}>{s.full_name}</td><td style={{...cellStyle, color: '#1f6b45'}}>{b.pos}</td><td style={{...cellStyle, color: '#a12222'}}>{b.neg}</td><td style={cellStyle}>{b.points}</td></tr>); })}</tbody>
          </> : <>
            <thead><tr>{th('الفصل')}{th('إيجابي')}{th('سلبي')}{th('مجموع النقاط')}</tr></thead>
            <tbody>{shown.map(c => { const b = sumClass(c.id, behByStudent, zeroBeh); return (
              <tr key={c.id}><td style={cellStyle}><b>{c.name}</b></td><td style={{...cellStyle, color: '#1f6b45'}}>{b.pos}</td><td style={{...cellStyle, color: '#a12222'}}>{b.neg}</td><td style={cellStyle}>{b.points}</td></tr>); })}</tbody>
          </>}
        </table>
      )}
      {kind === 'attendance' && <small className="no-print" style={{color: '#4a6072'}}>نسبة الحضور = (حاضر + متأخر) ÷ الأيام المسجّلة. الأيام غير المسجّلة لا تُحسب.</small>}
      <Signatures girls={girls} sig={s.sig}/>
    </section>}

    {kind === 'attendance' && !classId && !loading && <AttendanceAnalysis rows={attRows()} schoolDays={schoolDays} subtitle={`شهر ${monthLabel} · الأيام الدراسية حتى الآن: ${schoolDays}`} school={school} theme={t} girls={girls}/>}

    {kind === 'staff' && <section style={cardStyle}>
      <PrintHeader school={school} title="بيان المنسوبين وإسناد الفصول والمواد"/>
      <h2 className="no-print" style={{marginTop: 0, fontSize: 18}}>المنسوبون ({staff.length})</h2>
      <table style={tableStyle}>
        <thead><tr>{th('م')}{th('الاسم')}{th('الدور')}{th('الفصول والمواد')}{th('عدد الإسنادات')}</tr></thead>
        <tbody>{staff.map((m, i) => { const list = assignText(m.user_id); return (
          <tr key={m.user_id}><td style={cellStyle}>{i + 1}</td><td style={cellStyle}><b>{m.full_name}</b></td><td style={cellStyle}>{roleWord(m.role)}</td>
            <td style={cellStyle}>{list.length ? list.map((x, j) => <div key={j}>{x}</div>) : <span style={{color: '#9fb0c0'}}>—</span>}</td><td style={cellStyle}>{list.length}</td></tr>); })}</tbody>
      </table>
      <Signatures girls={girls} who={['deputy', 'admin']} sig={s.sig}/>
    </section>}
  </>;
}
