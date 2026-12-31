'use client';
import {PrincipalMarks} from '../../_components/PrincipalMarks';
import {Suspense, useEffect, useState} from 'react';
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {useSchool} from '../../../lib/useSchool';
import {monthLocal, STATUS_LABEL} from '../../../lib/dates';
import {isManager} from '../../../lib/roles';
import {teacherCanOpenClass} from '../../../lib/my-classes';
import {HomeLink} from '../../_components/HomeLink';

type Student = {id: string; full_name: string};
type Line = {name: string; absent: number; late: number; excused: number};
type Note = {name: string; day: string; status: string; reason: string};

// تقرير الغياب الشهري للفصل: /classes/report?id=...
export default function ReportPage() {
  return <Suspense fallback={null}><Report /></Suspense>;
}

function lastDay(month: string) {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
}

function Report() {
  const id = useSearchParams().get('id') ?? '';
  const {ready, profile, theme: t} = useSchool();
  const [month, setMonth] = useState(monthLocal());
  const [className, setClassName] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ready || !id) return;
    (async () => {
      setError('');
      const db = supabase();
      const {data: {user}} = await db.auth.getUser();
      if (profile && !await teacherCanOpenClass(db, {schoolId: profile.school_id, manager: isManager(profile.role), teacherId: user?.id, classId: id})) {
        setError('هذا الفصل ليس من فصولك'); return;
      }
      const [c, s] = await Promise.all([
        db.from('classes').select('name').eq('id', id).single(),
        db.from('students').select('id,full_name').eq('class_id', id).order('full_name'),
      ]);
      if (c.error || s.error) { setError('تعذر تحميل الفصل'); return; }
      setClassName(c.data.name);
      const students: Student[] = s.data ?? [];
      if (!students.length) { setLines([]); setNotes([]); return; }
      const {data, error: e} = await db.from('attendance').select('student_id,status,day,reason').gte('day', `${month}-01`).lte('day', lastDay(month)).in('student_id', students.map(x => x.id));
      if (e) { setError('تعذر تحميل الغياب'); return; }
      const by: Record<string, Line> = {};
      for (const st of students) by[st.id] = {name: st.full_name, absent: 0, late: 0, excused: 0};
      for (const r of data ?? []) {
        if (r.status === 'absent') by[r.student_id].absent++;
        else if (r.status === 'late') by[r.student_id].late++;
        else if (r.status === 'excused') by[r.student_id].excused++;
      }
      setLines(students.map(st => by[st.id]));
      const nm = new Map(students.map(st => [st.id, st.full_name]));
      setNotes((data ?? []).filter(r => r.reason).sort((a, b) => a.day.localeCompare(b.day)).map(r => ({name: nm.get(r.student_id) ?? '', day: r.day, status: r.status, reason: r.reason as string})));
    })();
  }, [ready, id, month]);

  function exportCsv() {
    // نسبق النص الذي يبدأ بـ = + - @ بعلامة ' حتى لا يفتحه Excel معادلةً.
    const esc = (v: string | number) => { let s = String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
    // علامة BOM لتظهر العربية صحيحة عند فتح الملف في Excel.
    const csv = '﻿' + [['الطالب', 'غياب', 'تأخر', 'بعذر'], ...lines.map(l => [l.name, l.absent, l.late, l.excused])].map(r => r.map(esc).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
    a.download = `غياب-${className}-${month}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const tot = lines.reduce((a, l) => ({absent: a.absent + l.absent, late: a.late + l.late, excused: a.excused + l.excused}), {absent: 0, late: 0, excused: 0});
  const cell: React.CSSProperties = {padding: '8px 10px', borderBottom: '1px solid #e1e8ee', textAlign: 'center'};
  return (
    <main style={{maxWidth: 720, margin: 'auto', padding: 20}}>
      <HomeLink role={profile?.role} theme={t} className="no-print"/>
      <div className="report-head" style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0}}>تقرير الغياب الشهري</h1>
        <p style={{margin: '6px 0 0'}}>{profile?.schools?.name} — فصل {className} — {new Date(`${month}-15T12:00:00`).toLocaleDateString('ar-SA', {month: 'long', year: 'numeric', calendar: 'gregory'})}</p>
      </div>
      <div className="no-print" style={{display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', margin: '14px 0'}}>
        <input aria-label="الشهر" type="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} style={{padding: 10, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16}}/>
        <button type="button" onClick={exportCsv} disabled={!lines.length} style={{minHeight: 42, padding: '0 16px', borderRadius: 10, border: `1.5px solid ${t.primary}`, background: 'white', color: t.primary, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'}}>تصدير Excel</button>
        <button type="button" onClick={() => window.print()} style={{minHeight: 42, padding: '0 16px', borderRadius: 10, border: 0, background: t.primary, color: 'white', fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'}}>طباعة / PDF</button>
      </div>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      <table style={{width: '100%', borderCollapse: 'collapse', background: 'white', borderRadius: 14}}>
        <thead><tr style={{background: t.soft}}><th style={{...cell, textAlign: 'start'}}>الطالب</th><th style={cell}>غياب</th><th style={cell}>تأخر</th><th style={cell}>بعذر</th></tr></thead>
        <tbody>
          {lines.map(l => <tr key={l.name}><td style={{...cell, textAlign: 'start'}}>{l.name}</td><td style={cell}>{l.absent}</td><td style={cell}>{l.late}</td><td style={cell}>{l.excused}</td></tr>)}
          {lines.length > 0 && <tr style={{fontWeight: 700}}><td style={{...cell, textAlign: 'start'}}>المجموع</td><td style={cell}>{tot.absent}</td><td style={cell}>{tot.late}</td><td style={cell}>{tot.excused}</td></tr>}
        </tbody>
      </table>
      {lines.length === 0 && !error && <p>لا يوجد طلاب في هذا الفصل.</p>}
      {notes.length > 0 && (
        <section style={{marginTop: 16, background: 'white', borderRadius: 14, padding: '12px 16px'}}>
          <h2 style={{margin: '0 0 8px', fontSize: 17}}>أسباب الغياب والتأخر</h2>
          <ul style={{margin: 0, paddingInlineStart: 20, lineHeight: 1.9}}>
            {notes.map((n, i) => <li key={i}><b>{n.name}</b> — {n.day} ({STATUS_LABEL[n.status]}): {n.reason}</li>)}
          </ul>
        </section>
      )}
      <div className="print-only" style={{display: 'none', marginTop: 40, justifyContent: 'space-between', gap: 24}}>
        <div style={{flex: 1, borderTop: '1px solid #000', paddingTop: 6, textAlign: 'center'}}>المعلم</div>
        <div style={{flex: 1, borderTop: '1px solid #000', paddingTop: 6, textAlign: 'center'}}>وكيل شؤون الطلاب</div>
        <div style={{flex: 1, borderTop: '1px solid #000', paddingTop: 6, textAlign: 'center'}}>{profile?.schools?.school_type === 'girls' ? 'مديرة المدرسة' : 'مدير المدرسة'}<br/><PrincipalMarks/></div>
      </div>
      <style>{'@media print{.no-print{display:none!important}.print-only{display:flex!important}body{background:white!important;color:black!important}main{max-width:none!important;padding:0!important}.report-head{background:none!important;color:black!important;padding:0 0 8px!important;text-align:center}.report-head h1{font-size:19px}.report-head p{margin:2px 0 0!important}}'}</style>
      {/* الكشف في ورقة A4 واحدة: ارتفاع الصف بحسب عدد الطلاب. */}
      <style>{`@media print{table{font-size:12px}th,td{height:${Math.min(28, Math.max(15, Math.floor(760 / (lines.length + 2))))}px;box-sizing:border-box;padding:0 8px!important;line-height:1.2;border:1px solid #999!important}tr{break-inside:avoid}}`}</style>
      <Link className="no-print" href={`/classes/attendance?id=${id}`} style={{display: 'block', marginTop: 20, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى تسجيل الغياب</Link>
    </main>
  );
}
