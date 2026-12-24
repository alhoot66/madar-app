'use client';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {supabase} from '../../lib/supabase';
import {fetchAll} from '../../lib/fetch-all';
import {todayLocal, weekStart, monthStart, formatDay} from '../../lib/dates';
import {downloadCsv} from '../../lib/csv';
import type {Theme} from '../../lib/theme';
import {PrintHeader, Signatures, cardStyle, cellStyle, tableStyle, btnStyle, inputStyle} from './PrincipalShell';

// «المتابعة الإدارية للمعلمين» (كما في نسخة مدار السابقة): لوحة اليوم، تسجيل ملاحظة، المناوبة، التقارير.
// البيانات في جدول teacher_notes (ملف 028). تسجيل الغائب يضيفه أيضًا إلى teacher_absences لحصص الانتظار.

export type NoteKind = 'absent' | 'late_start' | 'late_class' | 'early_leave' | 'duty_absent' | 'duty_late' | 'no_participation' | 'positive' | 'other';
export const NOTE_LABEL: Record<NoteKind, string> = {
  absent: 'عدم الحضور',
  late_start: 'التأخر عن بداية الدوام',
  late_class: 'التأخر عن الحصة',
  early_leave: 'الخروج قبل نهاية الدوام',
  duty_absent: 'عدم حضور المناوبة',
  duty_late: 'التأخر عن المناوبة',
  no_participation: 'عدم المشاركة',
  positive: 'ملاحظة إيجابية',
  other: 'أخرى',
};
const KINDS = Object.keys(NOTE_LABEL) as NoteKind[];

type Member = {user_id: string; full_name: string; role: string; active: boolean};
type Note = {id: string; teacher_id: string; day: string; at_time: string | null; kind: NoteKind; details: string | null; created_at: string};
type Tab = 'today' | 'note' | 'duty' | 'reports';

const badgeBase: React.CSSProperties = {padding: '4px 10px', borderRadius: 12, fontSize: 12, fontWeight: 700, display: 'inline-block'};
const BADGE = {ok: {background: '#dcfce7', color: '#166534'}, warn: {background: '#fef3c7', color: '#92400e'}, bad: {background: '#fee2e2', color: '#991b1b'}};

const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const MISSING = 'تعذر الحفظ أو التحميل. تأكد من تنفيذ ملف 028_teacher_followup.sql (أو madar-principal-all.sql) في Supabase.';

export function TeacherFollowup({theme: t, schoolId, school, girls}: {theme: Theme; schoolId: string; school?: string | null; girls: boolean}) {
  const today = todayLocal();
  const [tab, setTab] = useState<Tab>('today');
  const [members, setMembers] = useState<Member[]>([]);
  const [todayNotes, setTodayNotes] = useState<Note[]>([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const teacherWord = girls ? 'المعلمة' : 'المعلم';

  const [subjects, setSubjects] = useState<Map<string, string>>(new Map());
  const [recorded, setRecorded] = useState<Set<string>>(new Set());

  const loadToday = useCallback(async () => {
    const {data, error} = await supabase().from('teacher_notes').select('id,teacher_id,day,at_time,kind,details,created_at').eq('day', today).order('created_at', {ascending: false});
    if (error) { setError(MISSING); return; }
    setTodayNotes((data ?? []) as Note[]);
  }, [today]);

  useEffect(() => {
    (async () => {
      const {data} = await supabase().from('profiles').select('user_id,full_name,role,active').order('full_name');
      setMembers(((data ?? []) as Member[]).filter(m => m.active !== false && m.role === 'teacher'));
      // التخصص = المواد المسندة للمعلم، والسجلات = هل رصد غياب طلابه اليوم.
      const db = supabase();
      const [a, r, pr] = await Promise.all([
        db.from('teacher_assignments').select('teacher_id,subjects(name)'),
        db.from('attendance').select('recorded_by').eq('day', today).not('recorded_by', 'is', null).limit(5000),
        fetchAll<{recorded_by: string | null}>((x, y) => db.from('period_attendance').select('recorded_by').eq('day', today).order('id').range(x, y)).catch(() => []),
      ]);
      const sm = new Map<string, Set<string>>();
      for (const x of (a.data ?? []) as unknown as {teacher_id: string; subjects: {name: string} | null}[]) if (x.subjects?.name) (sm.get(x.teacher_id) ?? sm.set(x.teacher_id, new Set()).get(x.teacher_id)!).add(x.subjects.name);
      setSubjects(new Map([...sm].map(([k, v]) => [k, [...v].join('، ')])));
      setRecorded(new Set([...((r.data ?? []) as {recorded_by: string}[]), ...pr].map(x => x.recorded_by).filter(Boolean) as string[]));
      await loadToday();
    })();
  }, [loadToday, today]);

  const name = useMemo(() => new Map(members.map(m => [m.user_id, m.full_name])), [members]);
  const has = (teacherId: string, kinds: NoteKind[]) => todayNotes.find(n => n.teacher_id === teacherId && kinds.includes(n.kind));

  async function addNote(n: {teacher_id: string; kind: NoteKind; day: string; at_time: string | null; details: string | null}) {
    const {error} = await supabase().from('teacher_notes').insert({...n, school_id: schoolId});
    if (error) throw new Error(MISSING);
  }
  async function removeKinds(teacherId: string, kinds: NoteKind[]) {
    const {error} = await supabase().from('teacher_notes').delete().eq('teacher_id', teacherId).eq('day', today).in('kind', kinds);
    if (error) throw new Error(MISSING);
  }

  /** الحالة اليومية: حاضر / غائب / متأخر. الغائب يُضاف أيضًا إلى غياب المعلمين لحصص الانتظار. */
  async function setStatus(teacherId: string, status: 'present' | 'absent' | 'late') {
    setBusy(true); setError(''); setMsg('');
    try {
      await removeKinds(teacherId, ['absent', 'late_start']);
      const db = supabase();
      if (status === 'absent') {
        await addNote({teacher_id: teacherId, kind: 'absent', day: today, at_time: null, details: null});
        await db.from('teacher_absences').upsert({school_id: schoolId, teacher_id: teacherId, day: today}, {onConflict: 'teacher_id,day'});
      } else {
        // حضر المعلم: تعود حصصه إليه، فلا يبقى انتظارها عند غيره.
        const c = await db.from('cover_lessons').delete().eq('absent_teacher_id', teacherId).eq('day', today);
        const a = await db.from('teacher_absences').delete().eq('teacher_id', teacherId).eq('day', today);
        if (c.error || a.error) throw new Error('تعذر إلغاء الغياب وحصص الانتظار. حاول مرة أخرى.');
        if (status === 'late') await addNote({teacher_id: teacherId, kind: 'late_start', day: today, at_time: nowHHMM(), details: null});
      }
      await loadToday();
    } catch (e) { setError(e instanceof Error ? e.message : MISSING); }
    setBusy(false);
  }

  async function allPresent() {
    setBusy(true); setError('');
    try {
      const db = supabase();
      const {error} = await db.from('teacher_notes').delete().eq('day', today).in('kind', ['absent', 'late_start']);
      if (error) throw new Error(MISSING);
      const c = await db.from('cover_lessons').delete().eq('school_id', schoolId).eq('day', today);
      const a = await db.from('teacher_absences').delete().eq('school_id', schoolId).eq('day', today);
      if (c.error || a.error) throw new Error('تعذر إلغاء الغياب وحصص الانتظار. حاول مرة أخرى.');
      await loadToday();
      setMsg('سُجّل كل المعلمين حاضرين اليوم.');
    } catch (e) { setError(e instanceof Error ? e.message : MISSING); }
    setBusy(false);
  }

  async function setDuty(teacherId: string, status: 'present' | 'absent' | 'late') {
    setBusy(true); setError('');
    try {
      await removeKinds(teacherId, ['duty_absent', 'duty_late']);
      if (status !== 'present') await addNote({teacher_id: teacherId, kind: status === 'absent' ? 'duty_absent' : 'duty_late', day: today, at_time: nowHHMM(), details: null});
      await loadToday();
    } catch (e) { setError(e instanceof Error ? e.message : MISSING); }
    setBusy(false);
  }

  async function deleteNote(id: string) {
    const {error} = await supabase().from('teacher_notes').delete().eq('id', id);
    if (error) setError(MISSING); else loadToday();
  }

  const count = (kinds: NoteKind[]) => new Set(todayNotes.filter(n => kinds.includes(n.kind)).map(n => n.teacher_id)).size;
  const absentN = count(['absent']), lateN = count(['late_start']);
  const tabBtn = (k: Tab, label: string) => <button type="button" onClick={() => { setTab(k); setMsg(''); }} style={btnStyle(t, tab === k)}>{label}</button>;
  const statusBtn = (on: boolean, color: string, label: string, onClick: () => void) => (
    <button type="button" disabled={busy} onClick={onClick} style={{minHeight: 30, padding: '0 10px', borderRadius: 6, fontSize: 13, border: `1.5px solid ${color}`, background: on ? color : 'white', color: on ? 'white' : color, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'}}>{label}</button>
  );

  return <>
    <div className="no-print" style={{...cardStyle, display: 'flex', flexWrap: 'wrap', gap: 8}}>
      {tabBtn('today', 'لوحة اليوم')}{tabBtn('note', 'تسجيل ملاحظة')}{tabBtn('duty', 'المناوبة')}{tabBtn('reports', 'التقارير')}
    </div>
    {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
    {msg && <p role="status" style={{color: '#1d6f6b', fontWeight: 700}}>{msg}</p>}

    {tab === 'today' && <>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12, marginTop: 16}}>
        {([['الحاضرون', members.length - absentN, '#1f6b45'], ['الغائبون', absentN, '#a12222'], ['المتأخرون', lateN, '#b26a00'], ['ملاحظات اليوم', todayNotes.length, t.primary]] as const).map(([label, n, color]) => (
          <div key={label} style={{background: 'white', borderRadius: 14, padding: 16}}><div style={{fontSize: 28, fontWeight: 800, color}}>{n}</div><small>{label} اليوم</small></div>
        ))}
      </div>
      <section style={cardStyle}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap'}}>
          <h2 style={{margin: 0, fontSize: 18}}>الحالة اليومية {girls ? 'للمعلمات' : 'للمعلمين'} — {formatDay(today)}</h2>
          <button type="button" disabled={busy} onClick={allPresent} style={btnStyle(t)}>تحديد الكل حاضر</button>
        </div>
        {members.length === 0 ? <p style={{color: '#4a6072'}}>لا يوجد معلمون بعد.</p> :
          <div style={{overflowX: 'auto'}}><table style={{width: '100%', borderCollapse: 'collapse', marginTop: 10}}>
            <thead><tr>{[`اسم ${teacherWord}`, 'التخصص', 'الحضور والانصراف', 'حالة الخطط والسجلات'].map(h => <th key={h} style={{padding: 12, textAlign: 'right', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', color: 'var(--d-side)'}}>{h}</th>)}</tr></thead>
            <tbody>{members.map(m => {
            const absent = !!has(m.user_id, ['absent']), late = has(m.user_id, ['late_start']);
            const badge = absent ? {cls: BADGE.bad, text: 'غائب'} : late ? {cls: BADGE.warn, text: `تأخر${late.at_time ? ` (${late.at_time})` : ''}`} : {cls: BADGE.ok, text: 'حاضر'};
            const rec = recorded.has(m.user_id);
            const td: React.CSSProperties = {padding: 12, textAlign: 'right', borderBottom: '1px solid #e2e8f0', verticalAlign: 'middle'};
            return (
              <tr key={m.user_id}>
                <td style={td}><b>{m.full_name}</b></td>
                <td style={td}>{subjects.get(m.user_id) || <small style={{color: '#94a3b8'}}>—</small>}</td>
                <td style={td}>
                  <span style={{...badgeBase, ...badge.cls}}>{badge.text}</span>
                  <div className="no-print" style={{display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6}}>
                    {statusBtn(!absent && !late, '#166534', 'حاضر', () => setStatus(m.user_id, 'present'))}
                    {statusBtn(absent, '#a12222', 'غائب', () => setStatus(m.user_id, 'absent'))}
                    {statusBtn(!!late, '#92400e', 'متأخر', () => setStatus(m.user_id, 'late'))}
                  </div>
                </td>
                <td style={td}><span style={{...badgeBase, ...(rec ? BADGE.ok : BADGE.warn)}}>{rec ? 'مكتملة: رصد الغياب اليوم' : 'لم يرصد الغياب اليوم'}</span></td>
              </tr>
            );
          })}</tbody></table></div>}
        <small style={{display: 'block', marginTop: 8, color: '#4a6072'}}>{teacherWord} الغائب يظهر تلقائيًا في «حصص الانتظار» لتوزيع حصصه.</small>
      </section>
      <section style={cardStyle}>
        <h2 style={{marginTop: 0, fontSize: 18}}>آخر الملاحظات</h2>
        {todayNotes.length === 0 ? <p style={{color: '#4a6072', margin: 0}}>لا ملاحظات اليوم.</p> :
          <table style={tableStyle}><tbody>{todayNotes.map(n => (
            <tr key={n.id}>
              <td style={cellStyle}><b>{name.get(n.teacher_id) ?? '؟'}</b></td>
              <td style={cellStyle}>{NOTE_LABEL[n.kind]}{n.at_time ? ` — ${n.at_time}` : ''}{n.details ? <div><small>{n.details}</small></div> : null}</td>
              <td style={{...cellStyle, textAlign: 'end'}}><button type="button" onClick={() => deleteNote(n.id)} aria-label="حذف" style={{border: 0, background: 'none', color: '#a12222', fontSize: 18, cursor: 'pointer'}}>×</button></td>
            </tr>))}</tbody></table>}
      </section>
    </>}

    {tab === 'note' && <NoteForm theme={t} members={members} teacherWord={teacherWord} onSave={async n => {
      setError(''); setMsg('');
      try {
        await addNote(n);
        if (n.kind === 'absent' && n.day === today) await supabase().from('teacher_absences').upsert({school_id: schoolId, teacher_id: n.teacher_id, day: n.day}, {onConflict: 'teacher_id,day'});
        await loadToday(); setMsg('حُفظت الملاحظة.'); return true;
      } catch (e) { setError(e instanceof Error ? e.message : MISSING); return false; }
    }}/>}

    {tab === 'duty' && (
      <section style={cardStyle}>
        <h2 style={{marginTop: 0, fontSize: 18}}>المناوبة اليومية — {formatDay(today)}</h2>
        <p style={{marginTop: 0, color: '#4a6072'}}>اختر حالة كل {teacherWord}: حضر، لم يحضر، أو متأخر. تُحفظ مباشرة في التقارير.</p>
        <table style={tableStyle}><tbody>{members.map(m => {
          const ab = !!has(m.user_id, ['duty_absent']), lt = !!has(m.user_id, ['duty_late']);
          return (
            <tr key={m.user_id}>
              <td style={cellStyle}><b>{m.full_name}</b></td>
              <td style={{...cellStyle, display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'end'}}>
                {statusBtn(!ab && !lt, '#1f6b45', 'حضر', () => setDuty(m.user_id, 'present'))}
                {statusBtn(ab, '#a12222', 'لم يحضر', () => setDuty(m.user_id, 'absent'))}
                {statusBtn(lt, '#b26a00', 'متأخر', () => setDuty(m.user_id, 'late'))}
              </td>
            </tr>
          );
        })}</tbody></table>
      </section>
    )}

    {tab === 'reports' && <Reports theme={t} members={members} school={school} girls={girls}/>}
  </>;
}

function NoteForm({theme: t, members, teacherWord, onSave}: {theme: Theme; members: Member[]; teacherWord: string; onSave: (n: {teacher_id: string; kind: NoteKind; day: string; at_time: string | null; details: string | null}) => Promise<boolean>}) {
  const [teacher, setTeacher] = useState('');
  const [kind, setKind] = useState<NoteKind>('late_start');
  const [day, setDay] = useState(todayLocal());
  const [time, setTime] = useState(nowHHMM());
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form style={{...cardStyle, display: 'grid', gap: 12, maxWidth: 560}} onSubmit={async e => {
      e.preventDefault(); if (!teacher) return;
      setBusy(true);
      const ok = await onSave({teacher_id: teacher, kind, day, at_time: time || null, details: details.trim() || null});
      setBusy(false);
      if (ok) setDetails('');
    }}>
      <h2 style={{margin: 0, fontSize: 18}}>تسجيل ملاحظة جديدة</h2>
      <label>{teacherWord}<br/>
        <select required value={teacher} onChange={e => setTeacher(e.target.value)} style={{...inputStyle, width: '100%'}}>
          <option value="">اختر…</option>
          {members.map(m => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}
        </select>
      </label>
      <label>نوع الملاحظة<br/>
        <select value={kind} onChange={e => setKind(e.target.value as NoteKind)} style={{...inputStyle, width: '100%'}}>
          {KINDS.map(k => <option key={k} value={k}>{NOTE_LABEL[k]}</option>)}
        </select>
      </label>
      <div style={{display: 'flex', gap: 10, flexWrap: 'wrap'}}>
        <label>التاريخ<br/><input type="date" required value={day} onChange={e => setDay(e.target.value)} style={inputStyle}/></label>
        <label>الوقت<br/><input type="time" value={time} onChange={e => setTime(e.target.value)} style={inputStyle}/></label>
      </div>
      <label>تفاصيل الملاحظة<br/><textarea value={details} maxLength={500} rows={3} onChange={e => setDetails(e.target.value)} style={{...inputStyle, width: '100%'}}/></label>
      <button type="submit" disabled={busy || !teacher} style={{...btnStyle(t, true), minHeight: 46}}>{busy ? 'جارٍ الحفظ...' : 'حفظ الملاحظة'}</button>
    </form>
  );
}

type Period = 'day' | 'week' | 'month' | 'year' | 'custom' | 'all';
/** بداية العام الدراسي: أول أغسطس الماضي. */
const yearStart = () => { const d = new Date(); const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-08-01`; };

function Reports({theme: t, members, school, girls}: {theme: Theme; members: Member[]; school?: string | null; girls: boolean}) {
  const [period, setPeriod] = useState<Period>('month');
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(todayLocal());
  const [teacher, setTeacher] = useState('');
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const range = useMemo((): [string | null, string | null] => {
    const today = todayLocal();
    switch (period) {
      case 'day': return [today, today];
      case 'week': return [weekStart(), today];
      case 'month': return [monthStart(), today];
      case 'year': return [yearStart(), today];
      case 'custom': return [from, to];
      default: return [null, null];
    }
  }, [period, from, to]);

  useEffect(() => {
    (async () => {
      setLoading(true); setError('');
      try {
        const db = supabase();
        const rows = await fetchAll<Note>((x, y) => {
          let q = db.from('teacher_notes').select('id,teacher_id,day,at_time,kind,details,created_at');
          if (range[0]) q = q.gte('day', range[0]);
          if (range[1]) q = q.lte('day', range[1]);
          if (teacher) q = q.eq('teacher_id', teacher);
          return q.order('day', {ascending: false}).range(x, y);
        });
        setNotes(rows);
      } catch { setError(MISSING); }
      setLoading(false);
    })();
  }, [range, teacher]);

  const name = new Map(members.map(m => [m.user_id, m.full_name]));
  const COLS: [string, NoteKind[]][] = [
    ['عدم الحضور', ['absent']], ['التأخر', ['late_start', 'late_class']], ['الخروج المبكر', ['early_leave']],
    ['المناوبة', ['duty_absent', 'duty_late']], ['عدم المشاركة', ['no_participation']], ['إيجابية', ['positive']], ['أخرى', ['other']],
  ];
  const n = (list: Note[], kinds: NoteKind[]) => list.filter(x => kinds.includes(x.kind)).length;
  const who = teacher ? members.filter(m => m.user_id === teacher) : members;
  const summary = who.map(m => { const mine = notes.filter(x => x.teacher_id === m.user_id); return {m, mine}; }).filter(r => teacher || r.mine.length);
  const periodText = range[0] ? (range[0] === range[1] ? formatDay(range[0]) : `من ${range[0]} إلى ${range[1]}`) : 'جميع البيانات';

  function csv() {
    downloadCsv(`madar-teacher-followup-${todayLocal()}.csv`, [
      [girls ? 'المعلمة' : 'المعلم', ...COLS.map(c => c[0]), 'الإجمالي'],
      ...summary.map(r => [r.m.full_name, ...COLS.map(c => n(r.mine, c[1])), r.mine.length]),
      [],
      [girls ? 'المعلمة' : 'المعلم', 'نوع الملاحظة', 'التاريخ', 'الوقت', 'التفاصيل'],
      ...notes.map(x => [name.get(x.teacher_id) ?? '', NOTE_LABEL[x.kind], x.day, x.at_time ?? '', x.details ?? '']),
    ]);
  }

  const pBtn = (k: Period, label: string) => <button type="button" onClick={() => setPeriod(k)} style={btnStyle(t, period === k)}>{label}</button>;
  return <>
    <section className="no-print" style={{...cardStyle, display: 'grid', gap: 10}}>
      <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
        {pBtn('day', 'يومي')}{pBtn('week', 'أسبوعي')}{pBtn('month', 'شهري')}{pBtn('year', 'العام الدراسي')}{pBtn('custom', 'فترة مخصصة')}{pBtn('all', 'جميع البيانات')}
      </div>
      {period === 'custom' && <div style={{display: 'flex', gap: 10, flexWrap: 'wrap'}}>
        <label>من تاريخ<br/><input type="date" value={from} onChange={e => setFrom(e.target.value)} style={inputStyle}/></label>
        <label>إلى تاريخ<br/><input type="date" value={to} onChange={e => setTo(e.target.value)} style={inputStyle}/></label>
      </div>}
      <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center'}}>
        <select value={teacher} onChange={e => setTeacher(e.target.value)} style={inputStyle}>
          <option value="">{girls ? 'جميع المعلمات' : 'جميع المعلمين'}</option>
          {members.map(m => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}
        </select>
        <span style={{flex: 1}}/>
        <button type="button" onClick={() => window.print()} style={btnStyle(t, true)}>طباعة التقرير</button>
        <button type="button" onClick={csv} style={btnStyle(t)}>تصدير Excel/CSV</button>
      </div>
    </section>
    {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
    <section style={cardStyle}>
      <PrintHeader school={school} title="تقرير المتابعة الإدارية للمعلمين" subtitle={periodText}/>
      {loading ? <p>جارٍ التحميل...</p> : <>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 8, marginBottom: 12}}>
          {[['إجمالي الملاحظات', notes.length] as const, ...COLS.map(c => [c[0], n(notes, c[1])] as const)].map(([l, v]) => (
            <div key={l} style={{border: '1px solid #e3e9ef', borderRadius: 12, padding: 10, textAlign: 'center'}}><b style={{fontSize: 22}}>{v}</b><div><small>{l}</small></div></div>
          ))}
        </div>
        <h3 style={{fontSize: 16}}>ملخص {girls ? 'المعلمات' : 'المعلمين'}</h3>
        {summary.length === 0 ? <p style={{color: '#4a6072'}}>لا ملاحظات في هذه الفترة.</p> :
          <table style={tableStyle}>
            <thead><tr><th style={cellStyle}>{girls ? 'المعلمة' : 'المعلم'}</th>{COLS.map(c => <th key={c[0]} style={cellStyle}>{c[0]}</th>)}<th style={cellStyle}>الإجمالي</th></tr></thead>
            <tbody>{summary.map(r => <tr key={r.m.user_id}><td style={cellStyle}><b>{r.m.full_name}</b></td>{COLS.map(c => <td key={c[0]} style={cellStyle}>{n(r.mine, c[1]) || ''}</td>)}<td style={cellStyle}><b>{r.mine.length}</b></td></tr>)}</tbody>
          </table>}
        {notes.length > 0 && <>
          <h3 style={{fontSize: 16}}>تفاصيل الملاحظات</h3>
          <table style={tableStyle}>
            <thead><tr><th style={cellStyle}>{girls ? 'المعلمة' : 'المعلم'}</th><th style={cellStyle}>نوع الملاحظة</th><th style={cellStyle}>التاريخ</th><th style={cellStyle}>الوقت</th><th style={cellStyle}>التفاصيل</th></tr></thead>
            <tbody>{notes.map(x => <tr key={x.id}><td style={cellStyle}>{name.get(x.teacher_id) ?? '؟'}</td><td style={cellStyle}>{NOTE_LABEL[x.kind]}</td><td style={cellStyle}>{x.day}</td><td style={cellStyle}>{x.at_time ?? ''}</td><td style={cellStyle}>{x.details ?? ''}</td></tr>)}</tbody>
          </table>
        </>}
      </>}
      <Signatures girls={girls} who={['deputy', 'admin']}/>
    </section>
  </>;
}
