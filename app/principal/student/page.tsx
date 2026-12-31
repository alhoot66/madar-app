'use client';
import {Suspense, useEffect, useState} from 'react';
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {fetchAll} from '../../../lib/fetch-all';
import {STATUS_LABEL, formatDay, localDay, schoolYearStart} from '../../../lib/dates';
import {currentYearTerm, termLabel} from '../../../lib/grades';
import {showPhone} from '../../../lib/phone';
import {DEGREE_LABEL, attendanceScore, behaviorScore, type Degree} from '../../../lib/violations';
import type {Theme} from '../../../lib/theme';
import {PrincipalShell, PrintHeader, Signatures, btnStyle, cardStyle, cellStyle, tableStyle} from '../../_components/PrincipalShell';

// ملف الطالب: حضوره وسلوكه ودرجاته ومشاركته ولجنته في صفحة واحدة. /principal/student?id=...
export default function Page() {
  return <PrincipalShell title="ملف الطالب">{({profile, theme, girls}) => <Suspense fallback={null}><StudentFile theme={theme} girls={girls} school={profile.schools?.name}/></Suspense>}</PrincipalShell>;
}

type Att = {day: string; status: string; reason: string | null};
type Violation = {id: string; degree: Degree; violation: string; day: string; deduction: number; notified: boolean};
type Merit = {id: string; merit: string; points: number; day: string};
type Note = {id: string; category: string; points: number; notes: string | null; created_at: string};
type Score = {subject_id: string; score: number; max_score: number};
type Seat = {seat_no: number; term_id: string; room_id: string};
type Data = {
  name: string; phone: string | null; className: string;
  att: Att[]; violations: Violation[]; merits: Merit[]; notes: Note[]; points: number;
  grades: {id: string; subject: string; got: number; of: number}[]; seat: {title: string; no: number; room: string} | null;
  failed: string[];
};

// ورقة واحدة في الغالب: مسافات أضيق عند الطباعة.
const PRINT_FIT = '@media print{#student-file section{padding:4px 8px!important;margin:0 0 8px!important}#student-file h2{font-size:15px;margin:0 0 4px!important}#student-file .sf-tiles{grid-template-columns:repeat(5,1fr)!important;margin:8px 0!important}#student-file .sf-tiles>div{padding:4px!important}}';

const round2 = (n: number) => Math.round(n * 100) / 100;

async function loadStudent(id: string, when: {year: number; term: number}): Promise<Data | null> {
  const db = supabase();
  const since = schoolYearStart();
  const s = await db.from('students').select('full_name,guardian_phone,class_id').eq('id', id).maybeSingle();
  if (s.error) throw new Error(s.error.message);
  if (!s.data) return null;
  // قسم تعذر تحميله يُذكر باسمه، ولا يظهر كأنه فارغ.
  const failed: string[] = [];
  const part = <T,>(label: string, p: Promise<T[]>) => p.catch(() => { failed.push(label); return [] as T[]; });
  const [cls, att, violations, merits, notes, points, scores, subjects, seats] = await Promise.all([
    s.data.class_id ? db.from('classes').select('name').eq('id', s.data.class_id).maybeSingle() : null,
    part('الحضور', fetchAll<Att>((a, b) => db.from('attendance').select('day,status,reason').eq('student_id', id).gte('day', since).order('day', {ascending: false}).range(a, b))),
    part('المخالفات', fetchAll<Violation>((a, b) => db.from('student_violations').select('id,degree,violation,day,deduction,notified').eq('student_id', id).order('day', {ascending: false}).order('id').range(a, b))),
    part('السلوك المتميز', fetchAll<Merit>((a, b) => db.from('student_merits').select('id,merit,points,day').eq('student_id', id).order('day', {ascending: false}).order('id').range(a, b))),
    part('ملاحظات المعلمين', fetchAll<Note>((a, b) => db.from('behavior').select('id,category,points,notes,created_at').eq('student_id', id).gte('created_at', since).order('created_at', {ascending: false}).order('id').range(a, b))),
    part('نقاط المشاركة', fetchAll<{points: number}>((a, b) => db.from('participation_points').select('points').eq('student_id', id).gte('day', since).order('id').range(a, b))),
    part('الدرجات', fetchAll<Score>((a, b) => db.from('grade_scores').select('subject_id,score,max_score').eq('student_id', id).eq('school_year', when.year).eq('term', when.term).order('id').range(a, b))),
    part('المواد', fetchAll<{id: string; name: string}>((a, b) => db.from('subjects').select('id,name').order('id').range(a, b))),
    part('لجنة الاختبار', fetchAll<Seat>((a, b) => db.from('exam_seats').select('seat_no,term_id,room_id').eq('student_id', id).order('id').range(a, b))),
  ]);

  const subjectName = new Map(subjects.map(x => [x.id, x.name]));
  const sums = new Map<string, {got: number; of: number}>();
  for (const x of scores) { const g = sums.get(x.subject_id) ?? {got: 0, of: 0}; g.got += Number(x.score); g.of += Number(x.max_score); sums.set(x.subject_id, g); }

  let seat: Data['seat'] = null;
  if (seats.length) {
    // أحدث فترة اختبارات فقط.
    const term = await db.from('exam_terms').select('id,title').in('id', seats.map(x => x.term_id)).order('created_at', {ascending: false}).limit(1);
    const mine = seats.find(x => x.term_id === term.data?.[0]?.id);
    const room = mine && await db.from('exam_rooms').select('number,place').eq('id', mine.room_id).maybeSingle();
    if (mine && room?.data) seat = {title: term.data![0].title, no: mine.seat_no, room: `${room.data.number}${room.data.place ? ` (${room.data.place})` : ''}`};
    else failed.push('لجنة الاختبار');
  }
  return {
    name: s.data.full_name, phone: s.data.guardian_phone, className: cls?.data?.name ?? '', att, violations, merits, notes,
    points: points.reduce((n, x) => n + x.points, 0), seat, failed: [...new Set(failed)],
    grades: [...sums].map(([k, g]) => ({id: k, subject: subjectName.get(k) ?? '—', got: round2(g.got), of: round2(g.of)})).sort((a, b) => a.subject.localeCompare(b.subject, 'ar')),
  };
}

function StudentFile({theme: t, girls, school}: {theme: Theme; girls: boolean; school?: string | null}) {
  const id = useSearchParams().get('id') ?? '';
  const [when] = useState(currentYearTerm);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let on = true;
    setData(null); setError('');
    const missing = girls ? 'لم نجد هذه الطالبة. افتح ملفها من قائمة الطالبات.' : 'لم نجد هذا الطالب. افتح ملفه من قائمة الطلاب.';
    if (!id) { setError(missing); return; }
    loadStudent(id, when).then(d => { if (on) { if (d) setData(d); else setError(missing); } }, () => { if (on) setError('تعذر تحميل ملف الطالب. حدّث الصفحة.'); });
    return () => { on = false; };
  }, [id, when, girls]);

  if (error) return <p role="alert" style={{color: '#a12222'}}>{error}</p>;
  if (!data) return <p>جارٍ التحميل...</p>;

  const n = (k: string) => data.att.filter(a => a.status === k).length;
  const total = data.att.length;
  const bad = (label: string) => data.failed.includes(label);
  const score = behaviorScore(data.violations.reduce((a, v) => a + v.deduction, 0), data.merits.reduce((a, m) => a + m.points, 0));
  const away = data.att.filter(a => a.status !== 'present');
  const tiles: [string, string, string?][] = [
    ['نسبة الحضور', bad('الحضور') ? '—' : total ? `${Math.round((n('present') + n('late')) / total * 100)}%` : 'لم يُرصد', total ? `من ${total} يومًا مرصودًا` : undefined],
    ['غياب بدون عذر', bad('الحضور') ? '—' : String(n('absent')), `بعذر ${n('excused')} · تأخر ${n('late')}`],
    ['درجة المواظبة', bad('الحضور') ? '—' : String(attendanceScore(n('absent'))), 'من 100'],
    ['درجة السلوك', bad('المخالفات') || bad('السلوك المتميز') ? '—' : String(score.total), 'من 100'],
    ['نقاط المشاركة', bad('نقاط المشاركة') ? '—' : String(data.points), 'هذا العام'],
  ];
  const card = (title: string, empty: string | null, body: React.ReactNode) => (
    <section style={{...cardStyle, margin: '0 0 16px', overflowX: 'auto', breakInside: 'avoid'}}><h2 style={{marginTop: 0, fontSize: 18}}>{title}</h2>{empty ? <p style={{color: '#4a6072', margin: 0}}>{empty}</p> : body}</section>
  );
  const none = (label: string, rows: unknown[], text: string) => bad(label) ? 'تعذر التحميل. حدّث الصفحة.' : rows.length ? null : text;

  return <div id="student-file">
    <style>{PRINT_FIT}</style>
    <PrintHeader school={school} title={girls ? 'ملف الطالبة' : 'ملف الطالب'}/>
    <section style={{...cardStyle, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center'}}>
      <div style={{flex: 1, minWidth: 200}}>
        <h2 style={{margin: 0}}>{data.name}</h2>
        <div style={{color: '#4a6072', marginTop: 4}}>{data.className || 'خارج قوائم الفصول'}{data.phone && <span className="no-print"> · ولي الأمر <span dir="ltr">{showPhone(data.phone)}</span></span>}</div>
        {data.seat && <div style={{marginTop: 4}}>{data.seat.title}: رقم الجلوس <b>{data.seat.no}</b>، اللجنة <b>{data.seat.room}</b></div>}
      </div>
      <Link className="no-print" href={`/principal/followup?student=${id}`} style={{...btnStyle(t), display: 'inline-flex', alignItems: 'center', textDecoration: 'none'}}>سجل السلوك والنماذج</Link>
      <button type="button" className="no-print" onClick={() => window.print()} style={btnStyle(t, true)}>طباعة الملف</button>
    </section>
    {data.failed.length > 0 && <p role="alert" style={{color: '#a12222'}}>تعذر تحميل: {data.failed.join('، ')}. حدّث الصفحة.</p>}

    <div className="sf-tiles" style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 10, margin: '16px 0'}}>
      {tiles.map(([label, value, note]) => <div key={label} style={{background: 'white', border: '1px solid #e3e9ef', borderRadius: 12, padding: 12, textAlign: 'center'}}>
        <small>{label}</small><div style={{fontSize: 24, fontWeight: 800}}>{value}</div>{note && <small style={{color: '#4a6072'}}>{note}</small>}</div>)}
    </div>

    <div style={{columns: '2 320px', columnGap: 16}}>
      {card(`الدرجات المرصودة (${termLabel(when.term)})`, none('الدرجات', data.grades, 'لم تُرصد درجات في هذا الفصل الدراسي.'),
        <><table style={tableStyle}><thead><tr><th style={cellStyle}>المادة</th><th style={cellStyle}>الدرجة</th><th style={cellStyle}>النسبة</th></tr></thead>
          <tbody>{data.grades.map(g => <tr key={g.id}><td style={cellStyle}>{g.subject}</td><td style={cellStyle}><b>{g.got}</b> من {g.of}</td><td style={cellStyle}>{g.of ? `${Math.round(g.got / g.of * 100)}%` : '—'}</td></tr>)}</tbody></table>
          <small style={{color: '#4a6072'}}>مجموع ما رصده المعلم حتى الآن، وقد لا تكون كل البنود مكتملة.</small></>)}
      {card('الغياب والتأخر هذا العام', none('الحضور', away, total ? 'لا غياب ولا تأخر.' : 'لم يُرصد حضور بعد.'),
        <><table style={tableStyle}><thead><tr><th style={cellStyle}>اليوم</th><th style={cellStyle}>الحالة</th><th style={cellStyle}>السبب</th></tr></thead>
          <tbody>{away.slice(0, 15).map(a => <tr key={a.day}><td style={cellStyle}>{formatDay(a.day)}</td><td style={{...cellStyle, fontWeight: 700, color: a.status === 'absent' ? '#a12222' : a.status === 'late' ? '#8a5200' : undefined}}>{STATUS_LABEL[a.status] ?? a.status}</td><td style={cellStyle}>{a.reason ?? ''}</td></tr>)}</tbody></table>
          {away.length > 15 && <small style={{color: '#4a6072'}}>يظهر أحدث 15 من {away.length}.</small>}</>)}
      {card('المخالفات', none('المخالفات', data.violations, 'لا توجد مخالفات.'),
        <table style={tableStyle}><thead><tr><th style={cellStyle}>اليوم</th><th style={cellStyle}>المخالفة</th><th style={cellStyle}>الحسم</th></tr></thead>
          <tbody>{data.violations.map(v => <tr key={v.id}><td style={cellStyle}>{formatDay(v.day)}</td><td style={cellStyle}>{v.violation}<br/><small style={{color: '#4a6072'}}>{DEGREE_LABEL[v.degree]} · {v.notified ? 'أُشعر ولي الأمر' : 'لم يُشعر ولي الأمر'}</small></td><td style={cellStyle}>{v.deduction}</td></tr>)}</tbody></table>)}
      {card('السلوك المتميز', none('السلوك المتميز', data.merits, 'لا يوجد سلوك متميز مسجل.'),
        <table style={tableStyle}><tbody>{data.merits.map(m => <tr key={m.id}><td style={cellStyle}>{formatDay(m.day)}</td><td style={cellStyle}>{m.merit}</td><td style={{...cellStyle, color: '#1f6b45', fontWeight: 700}} dir="ltr">+{m.points}</td></tr>)}</tbody></table>)}
      {card('ملاحظات المعلمين هذا العام', none('ملاحظات المعلمين', data.notes, 'لا توجد ملاحظات.'),
        <><table style={tableStyle}><tbody>{data.notes.slice(0, 15).map(b => <tr key={b.id}><td style={cellStyle}>{formatDay(localDay(b.created_at))}</td><td style={{...cellStyle, fontWeight: 700, color: b.category === 'positive' ? '#1f6b45' : '#a12222'}}>{b.category === 'positive' ? 'إيجابي' : 'سلبي'}</td><td style={cellStyle}>{b.notes ?? ''}</td></tr>)}</tbody></table>
          {data.notes.length > 15 && <small style={{color: '#4a6072'}}>يظهر أحدث 15 من {data.notes.length}.</small>}</>)}
    </div>
    <div style={{breakInside: 'avoid'}}><Signatures girls={girls} who={['deputy', 'admin']}/></div>
  </div>;
}
