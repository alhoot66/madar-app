'use client';
import {useEffect, useMemo, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {fetchAll} from '../../../lib/fetch-all';
import {todayLocal, daysAgo, dayStartIso} from '../../../lib/dates';
import {downloadCsv} from '../../../lib/csv';
import {PrincipalShell, PrintHeader, Signatures, cardStyle, cellStyle, tableStyle, btnStyle, inputStyle} from '../../_components/PrincipalShell';
import type {Theme} from '../../../lib/theme';
import {TeacherFollowup} from '../../_components/TeacherFollowup';

type Member = {user_id: string; full_name: string; role: string; active: boolean};
type Assign = {teacher_id: string; class_id: string; subject_id: string};
type Student = {id: string; class_id: string};
type AttToday = {student_id: string; recorded_by?: string | null};
type Activity = {who: string; at: string};

export default function AdminFollowupPage() {
  return <PrincipalShell title="المتابعة الإدارية للمعلمين">{({profile, theme, girls}) => <FollowupTabs theme={theme} schoolId={profile.school_id} school={profile.schools?.name} girls={girls}/>}</PrincipalShell>;
}

// قسمان: متابعة المعلمين أنفسهم (الحضور والتأخر والمناوبة والملاحظات والتقارير)، ورصد المعلمين لحضور طلابهم.
function FollowupTabs({theme: t, schoolId, school, girls}: {theme: Theme; schoolId: string; school?: string | null; girls: boolean}) {
  const [view, setView] = useState<'teachers' | 'recording'>('teachers');
  const big = (k: typeof view, label: string) => (
    <button type="button" onClick={() => setView(k)} style={{flex: 1, minHeight: 48, borderRadius: 14, border: `1.5px solid ${t.primary}`, background: view === k ? t.primary : 'white', color: view === k ? 'white' : t.primary, fontFamily: 'inherit', fontWeight: 700, fontSize: 16, cursor: 'pointer'}}>{label}</button>
  );
  return <>
    <div className="no-print" style={{display: 'flex', gap: 10, marginTop: 16}}>
      {big('teachers', girls ? 'متابعة المعلمات' : 'متابعة المعلمين')}
      {big('recording', 'رصد حضور الطلاب')}
    </div>
    {view === 'teachers' ? <TeacherFollowup theme={t} schoolId={schoolId} school={school} girls={girls}/> : <AdminFollowup theme={t} school={school} girls={girls}/>}
  </>;
}

const fmtAgo = (iso?: string) => {
  if (!iso) return 'لا نشاط مسجّل';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  const date = d.toLocaleDateString('ar-SA', {day: 'numeric', month: 'short'});
  return days <= 0 ? `اليوم (${iso.length === 10 ? date : d.toLocaleTimeString('ar-SA', {hour: 'numeric', minute: '2-digit'})})` : days === 1 ? 'أمس' : `قبل ${days} يوم (${date})`;
};

function AdminFollowup({theme: t, school, girls}: {theme: Theme; school?: string | null; girls: boolean}) {
  const today = todayLocal();
  const [members, setMembers] = useState<Member[]>([]);
  const [assigns, setAssigns] = useState<Assign[]>([]);
  const [classes, setClasses] = useState<Map<string, string>>(new Map());
  const [subjects, setSubjects] = useState<Map<string, string>>(new Map());
  const [students, setStudents] = useState<Student[]>([]);
  const [attToday, setAttToday] = useState<AttToday[]>([]);
  const [activity, setActivity] = useState<Map<string, string>>(new Map());
  const [filter, setFilter] = useState<'all' | 'missing' | 'done'>('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      const db = supabase();
      try {
        const since = daysAgo(60);
        const [p, a, c, sub, s, at, attRecent, beh, req] = await Promise.all([
          db.from('profiles').select('user_id,full_name,role,active').order('full_name'),
          db.from('teacher_assignments').select('teacher_id,class_id,subject_id'),
          db.from('classes').select('id,name'),
          db.from('subjects').select('id,name'),
          fetchAll<Student>((x, y) => db.from('students').select('id,class_id').range(x, y)),
          Promise.all([
            fetchAll<AttToday>((x, y) => db.from('attendance').select('*').eq('day', today).order('id').range(x, y)),
            // من رصد حصة ولم يتغير بها الغياب اليومي يُحسب راصدًا أيضًا.
            fetchAll<AttToday>((x, y) => db.from('period_attendance').select('student_id,recorded_by').eq('day', today).order('id').range(x, y)).catch(() => []),
          ]).then(x => x.flat()),
          // آخر نشاط: الغياب (recorded_by بعد ملف 022) والسلوك وطلبات الاعتماد.
          fetchAll<Record<string, string>>((x, y) => db.from('attendance').select('*').gte('day', since).not('recorded_by', 'is', null).order('day', {ascending: false}).range(x, y)).catch(() => []),
          fetchAll<{recorded_by: string; created_at: string}>((x, y) => db.from('behavior').select('recorded_by,created_at').gte('created_at', dayStartIso(since)).order('created_at', {ascending: false}).range(x, y)).catch(() => []),
          db.from('approval_requests').select('requested_by,created_at').gte('created_at', dayStartIso(since)).order('created_at', {ascending: false}).limit(1000),
        ]);
        if (p.error || a.error) throw new Error('load');
        setMembers((p.data ?? []) as Member[]);
        setAssigns((a.data ?? []) as Assign[]);
        setClasses(new Map((c.data ?? []).map(x => [x.id as string, x.name as string])));
        setSubjects(new Map((sub.data ?? []).map(x => [x.id as string, x.name as string])));
        setStudents(s); setAttToday(at);
        const acts: Activity[] = [
          ...attRecent.map(r => ({who: r.recorded_by, at: r.recorded_at || r.day})),
          ...beh.map(r => ({who: r.recorded_by, at: r.created_at})),
          ...((req.data ?? []) as {requested_by: string; created_at: string}[]).map(r => ({who: r.requested_by, at: r.created_at})),
        ];
        const last = new Map<string, string>();
        for (const x of acts) if (x.who && (!last.has(x.who) || x.at > last.get(x.who)!)) last.set(x.who, x.at);
        setActivity(last);
      } catch { setError('تعذر تحميل البيانات. تأكد من تنفيذ ملفات 020 و022 في Supabase.'); }
      setLoaded(true);
    })();
  }, [today]);

  // الفصول التي رُصد حضورها اليوم (أي صف لأي طالب من الفصل)، ومن رصد.
  const recordedClasses = useMemo(() => {
    const classOf = new Map(students.map(s => [s.id, s.class_id]));
    return new Set(attToday.map(r => classOf.get(r.student_id)).filter(Boolean) as string[]);
  }, [students, attToday]);
  const recordersToday = useMemo(() => new Set(attToday.map(r => r.recorded_by).filter(Boolean) as string[]), [attToday]);

  const teachers = members.filter(m => m.active !== false && m.role === 'teacher');
  const rows = teachers.map(m => {
    const mine = assigns.filter(a => a.teacher_id === m.user_id);
    const classIds = [...new Set(mine.map(a => a.class_id))];
    const done = classIds.filter(id => recordedClasses.has(id));
    const self = recordersToday.has(m.user_id);
    const status: 'done' | 'partial' | 'missing' | 'none' = classIds.length === 0 ? 'none' : self || done.length === classIds.length ? 'done' : done.length ? 'partial' : 'missing';
    return {m, mine, classIds, done, self, status, last: activity.get(m.user_id)};
  });
  const shown = rows
    .filter(r => filter === 'all' || (filter === 'done' ? r.status === 'done' : r.status === 'missing' || r.status === 'partial'))
    .filter(r => !search.trim() || r.m.full_name.includes(search.trim()));
  const counts = {done: rows.filter(r => r.status === 'done').length, missing: rows.filter(r => r.status === 'missing' || r.status === 'partial').length, none: rows.filter(r => r.status === 'none').length};
  const unassignedClasses = [...classes.entries()].filter(([id]) => !assigns.some(a => a.class_id === id));

  const STATUS_TEXT = {done: ['رصد اليوم', '#1f6b45'], partial: ['رصد جزئي', '#b26a00'], missing: ['لم يرصد بعد', '#a12222'], none: ['بلا فصول مسندة', '#9fb0c0']} as const;
  const assignLines = (list: Assign[]) => list.map(a => `${classes.get(a.class_id) ?? '?'} — ${subjects.get(a.subject_id) ?? '?'}`);

  function csv() {
    downloadCsv(`madar-admin-followup-${today}.csv`, [
      ['المعلم', 'الفصول والمواد', 'رصد الحضور اليوم', 'فصول رُصدت/المسندة', 'آخر نشاط'],
      ...shown.map(r => [r.m.full_name, assignLines(r.mine).join(' | '), STATUS_TEXT[r.status][0], `${r.done.length}/${r.classIds.length}`, r.last ?? '']),
    ]);
  }

  const teacherWord = girls ? 'المعلمات' : 'المعلمون';
  const tab = (k: typeof filter, label: string) => <button type="button" onClick={() => setFilter(k)} style={btnStyle(t, filter === k)}>{label}</button>;

  return <>
    <div className="no-print" style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, marginTop: 16}}>
      {[[`${teacherWord}`, teachers.length, t.primary], ['رصدوا الحضور اليوم', counts.done, '#1f6b45'], ['لم يرصدوا بعد', counts.missing, '#a12222'], ['بلا فصول مسندة', counts.none, '#4a6072']].map(([label, n, color]) => (
        <div key={label as string} style={{background: 'white', borderRadius: 14, padding: 16}}><div style={{fontSize: 28, fontWeight: 800, color: color as string}}>{n}</div><small>{label}</small></div>
      ))}
    </div>
    <div className="no-print" style={{...cardStyle, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center'}}>
      {tab('all', 'الكل')}{tab('missing', 'لم يرصدوا')}{tab('done', 'رصدوا')}
      <input placeholder="بحث بالاسم" value={search} onChange={e => setSearch(e.target.value)} style={inputStyle}/>
      <span style={{flex: 1}}/>
      <button type="button" onClick={() => window.print()} style={btnStyle(t, true)}>طباعة</button>
      <button type="button" onClick={csv} style={btnStyle(t)}>تنزيل CSV</button>
    </div>
    {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}

    <section style={cardStyle}>
      <PrintHeader school={school} title="المتابعة الإدارية — رصد الحضور ونشاط المعلمين" subtitle={new Date().toLocaleDateString('ar-SA', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'})}/>
      {!loaded ? <p>جارٍ التحميل...</p> : shown.length === 0 ? <p style={{color: '#4a6072'}}>لا نتائج.</p> :
        <table style={tableStyle}>
          <thead><tr><th style={cellStyle}>{girls ? 'المعلمة' : 'المعلم'}</th><th style={cellStyle}>الفصول والمواد</th><th style={cellStyle}>رصد الحضور اليوم</th><th style={cellStyle}>آخر نشاط</th></tr></thead>
          <tbody>{shown.map(r => (
            <tr key={r.m.user_id}>
              <td style={cellStyle}><b>{r.m.full_name}</b></td>
              <td style={cellStyle}>{r.mine.length ? assignLines(r.mine).map((x, i) => <div key={i}>{x}</div>) : <span style={{color: '#9fb0c0'}}>—</span>}</td>
              <td style={cellStyle}>
                <b style={{color: STATUS_TEXT[r.status][1]}}>{STATUS_TEXT[r.status][0]}</b>
                {r.classIds.length > 0 && <div><small>{r.done.length} من {r.classIds.length} فصل</small></div>}
                {r.status === 'partial' && <div><small style={{color: '#a12222'}}>لم يُرصد: {r.classIds.filter(id => !r.done.includes(id)).map(id => classes.get(id)).join('، ')}</small></div>}
              </td>
              <td style={cellStyle}>{fmtAgo(r.last)}</td>
            </tr>))}</tbody>
        </table>}
      <small className="no-print" style={{display: 'block', marginTop: 8, color: '#4a6072'}}>
        «رصد اليوم» = سجّل الحضور بنفسه اليوم، أو رُصد حضور كل فصوله المسندة. آخر نشاط = آخر رصد حضور أو ملاحظة سلوك أو طلب اعتماد خلال 60 يومًا.
      </small>
      <Signatures girls={girls} who={['deputy', 'admin']}/>
    </section>

    {unassignedClasses.length > 0 && <section className="no-print" style={cardStyle}>
      <h2 style={{marginTop: 0, fontSize: 16}}>فصول بلا {girls ? 'معلمة' : 'معلم'} مسند</h2>
      <p style={{margin: 0}}>{unassignedClasses.map(([, n]) => n).join('، ')}</p>
    </section>}
  </>;
}
