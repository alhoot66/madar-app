'use client';
import {useCallback, useEffect, useMemo, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {fetchAll} from '../../lib/fetch-all';
import {todayLocal, monthStart, schoolYearStart} from '../../lib/dates';
import {downloadCsv} from '../../lib/csv';
import {normalizePhone} from '../../lib/phone';
import {waLink} from '../../lib/messages';
import type {Theme} from '../../lib/theme';
import {
  DEGREES, DEGREE_COLOR, DEGREE_LABEL, STAGES, VIOLATIONS, absenceStep, attendanceScore, behaviorScore, calcDeduction, getProcedure, procedureSteps, responsible, stageKey,
  MERIT_MAX, POSITIVE_MAX, type Degree,
} from '../../lib/violations';
import {CommitmentForm, MeritForm, ReferralForm, RulesView} from './BehaviorForms';
import {PrintHeader, Signatures, cardStyle, cellStyle, tableStyle, btnStyle, inputStyle} from './PrincipalShell';
import {CounselorCases} from './CounselorCases';
import {PrincipalName} from './PrincipalName';

// «السلوك والمواظبة» كما في نسخة مدار السابقة: الرئيسية، الطلاب، تسجيل مخالفة (مع المساعد الإجرائي)،
// التقارير، والنسخ الاحتياطي. الطلاب والفصول من بيانات المدرسة نفسها. المخالفات في student_violations (ملف 029).

type Cls = {id: string; name: string; stage: string | null};
type Student = {id: string; full_name: string; class_id: string; guardian_phone: string | null};
type Violation = {id: string; student_id: string; degree: Degree; violation: string; day: string; occurrence: number; deduction: number; procedure: string | null; notes: string | null; notified: boolean; created_at: string};
type Merit = {id: string; student_id: string; merit: string; points: number; day: string; notes: string | null};
type PrintForm = {kind: 'commit' | 'referral'; studentId: string; degree?: number; problem?: string};
export type BehaviorTab = 'home' | 'students' | 'add' | 'reports' | 'record' | 'rules' | 'cases';

const MERITS_MISSING = 'تعذر حفظ السلوك المتميز. تأكد من تنفيذ ملف madar-principal-all.sql (الجزء 037_student_merits) في Supabase.';
const MISSING = 'تعذر الحفظ أو التحميل. تأكد من تنفيذ ملف 029_student_violations.sql (أو madar-principal-all.sql) في Supabase.';
const Badge = ({d}: {d: Degree}) => <span style={{display: 'inline-block', minWidth: 26, padding: '2px 8px', borderRadius: 999, background: DEGREE_COLOR[d], color: 'white', fontWeight: 700, textAlign: 'center'}}>{d}</span>;

export function Behavior({theme: t, schoolId, school, girls, isAdmin, tab, setTab, notes, studentId = ''}: {notes?: React.ReactNode; theme: Theme; schoolId: string; school?: string | null; girls: boolean; isAdmin: boolean; tab: BehaviorTab; setTab: (t: BehaviorTab) => void; studentId?: string}) {
  const [classes, setClasses] = useState<Cls[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [violations, setViolations] = useState<Violation[]>([]);
  const [error, setError] = useState('');
  const [openStudent, setOpenStudent] = useState<string>(studentId);
  const [preselect, setPreselect] = useState<string>('');
  const [openViolation, setOpenViolation] = useState<string>('');
  const [merits, setMerits] = useState<Merit[]>([]);
  const [absent, setAbsent] = useState<Map<string, number>>(new Map());
  const [eduOffice, setEduOffice] = useState<string | null>(null);
  const [form, setForm] = useState<PrintForm | null>(null);
  const [addingMerit, setAddingMerit] = useState(false);

  const loadMerits = useCallback(async () => {
    const db = supabase();
    setMerits(await fetchAll<Merit>((a, b) => db.from('student_merits').select('id,student_id,merit,points,day,notes').order('created_at', {ascending: false}).range(a, b)).catch(() => [] as Merit[]));
  }, []);

  useEffect(() => {
    const db = supabase();
    loadMerits();
    fetchAll<{student_id: string}>((a, b) => db.from('attendance').select('student_id').eq('status', 'absent').gte('day', schoolYearStart()).order('student_id').range(a, b))
      .then(rows => { const m = new Map<string, number>(); rows.forEach(r => m.set(r.student_id, (m.get(r.student_id) ?? 0) + 1)); setAbsent(m); })
      .catch(() => {});
    db.from('schools').select('edu_office').eq('id', schoolId).maybeSingle()
      .then(({data}) => setEduOffice((data as {edu_office?: string | null} | null)?.edu_office ?? null));
  }, [loadMerits, schoolId]);

  async function addMerit(studentId: string, m: {merit: string; points: number; day: string; notes: string | null}) {
    const {error} = await supabase().from('student_merits').insert({school_id: schoolId, student_id: studentId, ...m});
    if (error) { setError(MERITS_MISSING); return; }
    setAddingMerit(false); await loadMerits();
  }
  async function removeMerit(id: string) {
    if (!confirm('حذف هذا السلوك المتميز؟')) return;
    const {error} = await supabase().from('student_merits').delete().eq('id', id);
    if (error) setError(MERITS_MISSING); else setMerits(ms => ms.filter(x => x.id !== id));
  }

  const loadViolations = useCallback(async () => {
    try {
      const db = supabase();
      setViolations(await fetchAll<Violation>((a, b) => db.from('student_violations').select('id,student_id,degree,violation,day,occurrence,deduction,procedure,notes,notified,created_at').order('created_at', {ascending: false}).range(a, b)));
    } catch { setError(MISSING); }
  }, []);

  const loadStudents = useCallback(async () => {
    const db = supabase();
    setStudents(await fetchAll<Student>((a, b) => db.from('students').select('id,full_name,class_id,guardian_phone').order('full_name').range(a, b)).catch(() => [] as Student[]));
  }, []);

  useEffect(() => {
    (async () => {
      const db = supabase();
      const [c, s] = await Promise.all([
        db.from('classes').select('id,name,stage').order('name'),
        fetchAll<Student>((a, b) => db.from('students').select('id,full_name,class_id,guardian_phone').order('full_name').range(a, b)).catch(() => [] as Student[]),
      ]);
      setClasses((c.data ?? []) as Cls[]); setStudents(s);
      await loadViolations();
    })();
  }, [loadViolations]);

  const cls = useMemo(() => new Map(classes.map(c => [c.id, c])), [classes]);
  const stu = useMemo(() => new Map(students.map(s => [s.id, s])), [students]);
  const studentWord = girls ? 'الطالبة' : 'الطالب';

  async function setNotified(v: Violation) {
    const {error} = await supabase().from('student_violations').update({notified: true}).eq('id', v.id);
    if (error) setError(MISSING); else setViolations(vs => vs.map(x => x.id === v.id ? {...x, notified: true} : x));
  }
  async function remove(v: Violation) {
    if (!confirm(`حذف مخالفة «${v.violation}»؟ لا يمكن التراجع.`)) return;
    const {error} = await supabase().from('student_violations').delete().eq('id', v.id);
    if (error) setError(MISSING); else { setViolations(vs => vs.filter(x => x.id !== v.id)); setOpenViolation(''); }
  }

  function whatsapp(v: Violation) {
    const s = stu.get(v.student_id);
    const phone = s?.guardian_phone ? normalizePhone(s.guardian_phone) : null;
    if (!s || !phone) { setError('لا يوجد رقم جوال صحيح لولي الأمر. أضفه من صفحة الفصل.'); return; }
    const msg = `ولي أمر ${studentWord} ${s.full_name}، نحيطكم علمًا بأنه تم رصد مخالفة سلوكية: «${v.violation}» من الدرجة ${v.degree} بتاريخ ${v.day}. عدد التكرار: ${v.occurrence}. الحسم لهذه المرة: ${v.deduction} درجة. الإجراء النظامي: ${v.procedure ?? ''} — ${school ?? ''}`;
    // رابط حقيقي وليس window.open: برامج سطح المكتب وأندرويد تلتقط الروابط فقط وتفتحها في واتساب.
    const a = document.createElement('a');
    a.href = waLink(msg, phone); a.target = '_blank'; a.rel = 'noreferrer';
    document.body.append(a); a.click(); a.remove();
    setNotified(v);
  }

  const tabBtn = (k: BehaviorTab, label: string) => <button type="button" onClick={() => { setTab(k); setOpenViolation(''); setForm(null); }} style={btnStyle(t, tab === k)}>{label}</button>;
  const formStudent = form ? stu.get(form.studentId) : undefined;

  const viewViolation = openViolation ? violations.find(v => v.id === openViolation) : undefined;

  return <>
    <div className="no-print" style={{...cardStyle, display: 'flex', flexWrap: 'wrap', gap: 8}}>
      {tabBtn('home', 'الرئيسية')}{tabBtn('students', 'الطلاب')}{tabBtn('add', 'تسجيل مخالفة')}{tabBtn('cases', girls ? 'حالات الموجهة' : 'حالات الموجه')}{tabBtn('reports', 'التقارير')}{tabBtn('rules', 'اللائحة')}
      {isAdmin && <Link href="/admin/backup" style={{...btnStyle(t), display: 'inline-flex', alignItems: 'center', textDecoration: 'none'}}>النسخ الاحتياطي</Link>}
    </div>
    {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}

    {form && formStudent ? (() => {
      const c = cls.get(formStudent.class_id);
      const fs = {name: formStudent.full_name, stage: c?.stage, className: c?.name};
      return (
        <section style={cardStyle}>
          <div className="no-print" style={{display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12}}>
            <button type="button" onClick={() => setForm(null)} style={btnStyle(t)}>رجوع</button>
            <button type="button" onClick={() => window.print()} style={btnStyle(t, true)}>طباعة</button>
          </div>
          {form.kind === 'commit'
            ? <CommitmentForm s={fs} school={school} eduOffice={eduOffice} girls={girls}/>
            : <ReferralForm s={fs} degree={form.degree} problem={form.problem} school={school} eduOffice={eduOffice} girls={girls}/>}
        </section>
      );
    })() : viewViolation ? <ViolationCard theme={t} v={viewViolation} s={stu.get(viewViolation.student_id)} c={cls.get(stu.get(viewViolation.student_id)?.class_id ?? '')} school={school} girls={girls}
      onBack={() => setOpenViolation('')} onReferral={() => setForm({kind: 'referral', studentId: viewViolation.student_id, degree: viewViolation.degree, problem: viewViolation.violation})} onWhatsapp={() => whatsapp(viewViolation)} onNotified={() => setNotified(viewViolation)} onDelete={() => remove(viewViolation)}/> : <>

    {tab === 'home' && <><div className="no-print"><Home theme={t} students={students} violations={violations} stu={stu} onAdd={() => setTab('add')} onOpen={id => setOpenViolation(id)}/></div>{notes}</>}

    {tab === 'students' && <Students theme={t} schoolId={schoolId} onAdded={loadStudents} students={students} classes={classes} cls={cls} violations={violations} studentWord={studentWord}
      onOpen={id => { setOpenStudent(id); setTab('record'); }}/>}

    {tab === 'cases' && <CounselorCases theme={t} schoolId={schoolId} girls={girls} violations={violations} onOpen={setOpenViolation}
      student={id => { const s = stu.get(id); return s ? {name: s.full_name, className: cls.get(s.class_id)?.name ?? ''} : null; }}/>}

    {tab === 'record' && openStudent && (() => {
      const s = stu.get(openStudent); if (!s) return null;
      const vs = violations.filter(v => v.student_id === s.id);
      const ms = merits.filter(m => m.student_id === s.id);
      const c = cls.get(s.class_id);
      const ded = vs.reduce((a, x) => a + x.deduction, 0);
      const score = behaviorScore(ded, ms.reduce((a, x) => a + x.points, 0));
      const days = absent.get(s.id) ?? 0;
      const step = absenceStep(days);
      return (
        <section style={cardStyle}>
          <div style={{display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap'}}>
            <div><h2 style={{margin: 0}}>{s.full_name}</h2><p style={{margin: '4px 0 0', color: '#4a6072'}}>{c?.stage ?? ''} — {c?.name ?? ''}</p></div>
            <div className="no-print" style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
              <Link href={`/principal/student?id=${s.id}`} style={{...btnStyle(t), display: 'inline-flex', alignItems: 'center', textDecoration: 'none'}}>{girls ? 'ملف الطالبة' : 'ملف الطالب'}</Link>
              <button type="button" onClick={() => { setPreselect(s.id); setTab('add'); }} style={btnStyle(t, true)}>+ تسجيل مخالفة</button>
              <button type="button" onClick={() => setAddingMerit(a => !a)} style={btnStyle(t)}>+ سلوك متميز</button>
              <button type="button" onClick={() => setForm({kind: 'commit', studentId: s.id})} style={btnStyle(t)}>نموذج الالتزام المدرسي</button>
              <button type="button" onClick={() => setForm({kind: 'referral', studentId: s.id, problem: step ? `الغياب بدون عذر (${days} أيام)` : undefined})} style={btnStyle(t)}>تحويل للموجه الطلابي</button>
            </div>
          </div>
          {addingMerit && <MeritForm theme={t} studentWord={studentWord} onSave={m => addMerit(s.id, m)} onCancel={() => setAddingMerit(false)}/>}
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, margin: '14px 0'}}>
            {[['جوال ولي الأمر', s.guardian_phone || '—'], ['عدد المخالفات', vs.length], ['إجمالي الحسم', ded],
              ['درجة السلوك', `${score.total} / 100`], [`السلوك الإيجابي (من ${POSITIVE_MAX})`, score.positive], [`السلوك المتميز (من ${MERIT_MAX})`, score.merit],
              ['غياب بدون عذر هذا العام', `${days} يوم`], ['درجة المواظبة', `${attendanceScore(days)} / 100`]].map(([l, v]) => (
              <div key={l as string} style={{border: '1px solid #e3e9ef', borderRadius: 12, padding: 10}}><small>{l}</small><div style={{fontSize: 20, fontWeight: 800, direction: 'ltr', textAlign: 'right'}}>{v}</div></div>
            ))}
          </div>
          {step && (
            <div style={{background: '#fff6e0', border: '1px solid #c98a1b', borderRadius: 10, padding: 10, marginBottom: 12}}>
              <b>إجراء الغياب ({step.title} بدون عذر):</b>
              <ul style={{margin: '4px 0 0'}}>{step.steps.map(x => <li key={x}>{x}</li>)}</ul>
            </div>
          )}
          <h3 style={{marginBottom: 6}}>المخالفات</h3>
          <table style={tableStyle}>
            <thead><tr><th style={cellStyle}>التاريخ</th><th style={cellStyle}>الدرجة</th><th style={cellStyle}>المخالفة</th><th style={cellStyle}>التكرار</th><th style={cellStyle}>الحسم</th><th style={cellStyle}/></tr></thead>
            <tbody>{vs.length === 0 ? <tr><td colSpan={6} style={cellStyle}>لا توجد مخالفات.</td></tr> : vs.map(v => (
              <tr key={v.id}><td style={cellStyle}>{v.day}</td><td style={cellStyle}><Badge d={v.degree}/></td><td style={cellStyle}>{v.violation}</td><td style={cellStyle}>{v.occurrence}</td><td style={cellStyle}>{v.deduction}</td>
                <td style={cellStyle}><button type="button" onClick={() => setOpenViolation(v.id)} style={btnStyle(t)}>التفاصيل</button></td></tr>
            ))}</tbody>
          </table>
          <h3 style={{marginBottom: 6}}>السلوك المتميز</h3>
          <table style={tableStyle}>
            <thead><tr><th style={cellStyle}>التاريخ</th><th style={cellStyle}>الممارسة</th><th style={cellStyle}>الدرجة</th><th style={cellStyle}/></tr></thead>
            <tbody>{ms.length === 0 ? <tr><td colSpan={4} style={cellStyle}>لا يوجد سلوك متميز مسجل.</td></tr> : ms.map(m => (
              <tr key={m.id}><td style={cellStyle}>{m.day}</td><td style={cellStyle}>{m.merit}{m.notes ? <><br/><small>{m.notes}</small></> : null}</td><td style={{...cellStyle, color: '#1f6b45', fontWeight: 700}}>+{m.points}</td>
                <td style={cellStyle}>{isAdmin && <button type="button" className="no-print" onClick={() => removeMerit(m.id)} style={{...btnStyle(t), color: '#a12222', borderColor: '#a12222'}}>حذف</button>}</td></tr>
            ))}</tbody>
          </table>
        </section>
      );
    })()}

    {tab === 'add' && <AddViolation theme={t} schoolId={schoolId} students={students} cls={cls} violations={violations} studentWord={studentWord} preselect={preselect}
      onSaved={async id => { setPreselect(''); await loadViolations(); setOpenViolation(id); }} onError={setError}/>}

    {tab === 'rules' && <RulesView theme={t} school={school}/>}

    {tab === 'reports' && <Reports theme={t} violations={violations} stu={stu} cls={cls} school={school} girls={girls}/>}
    </>}
  </>;
}

function Home({theme: t, students, violations, stu, onAdd, onOpen}: {theme: Theme; students: Student[]; violations: Violation[]; stu: Map<string, Student>; onAdd: () => void; onOpen: (id: string) => void}) {
  const today = todayLocal();
  const notNotified = violations.filter(v => !v.notified).length;
  const repeat = new Map<string, number>();
  violations.forEach(v => repeat.set(v.student_id, (repeat.get(v.student_id) ?? 0) + 1));
  const top = [...repeat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  return <>
    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, gap: 10, flexWrap: 'wrap'}}>
      <div><h2 style={{margin: 0, fontSize: 20}}>لوحة المدير</h2><small style={{color: '#4a6072'}}>متابعة السلوك والمخالفات في المدرسة</small></div>
      <button type="button" onClick={onAdd} style={btnStyle(t, true)}>+ تسجيل مخالفة</button>
    </div>
    <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12, marginTop: 12}}>
      {([['عدد الطلاب', students.length, t.primary], ['إجمالي المخالفات', violations.length, '#b33a2a'], ['مخالفات اليوم', violations.filter(v => v.day === today).length, '#c66a00'], ['لم يُشعر ولي الأمر', notNotified, '#7a1020']] as const).map(([l, n, c]) => (
        <div key={l} style={{background: 'white', borderRadius: 14, padding: 16}}><div style={{fontSize: 28, fontWeight: 800, color: c}}>{n}</div><small>{l}</small></div>
      ))}
    </div>
    <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 12}}>
      <section style={cardStyle}>
        <h3 style={{marginTop: 0}}>آخر المخالفات</h3>
        <table style={tableStyle}>
          <thead><tr><th style={cellStyle}>الطالب</th><th style={cellStyle}>الدرجة</th><th style={cellStyle}>المخالفة</th><th style={cellStyle}>التاريخ</th></tr></thead>
          <tbody>{violations.length === 0 ? <tr><td colSpan={4} style={cellStyle}>لا توجد بيانات بعد.</td></tr> : violations.slice(0, 7).map(v => (
            <tr key={v.id} onClick={() => onOpen(v.id)} style={{cursor: 'pointer'}}><td style={cellStyle}>{stu.get(v.student_id)?.full_name ?? ''}</td><td style={cellStyle}><Badge d={v.degree}/></td><td style={cellStyle}>{v.violation}</td><td style={cellStyle}>{v.day}</td></tr>
          ))}</tbody>
        </table>
      </section>
      <section style={cardStyle}>
        <h3 style={{marginTop: 0}}>تنبيهات</h3>
        {notNotified > 0 && <p style={{background: '#fff6e0', border: '1px solid #c98a1b', borderRadius: 10, padding: 10}}>يوجد <b>{notNotified}</b> مخالفة لم يُسجل إشعار ولي الأمر لها.</p>}
        {top.map(([id, c]) => <p key={id} style={{margin: '6px 0'}}>• {stu.get(id)?.full_name ?? ''} لديه {c} مخالفة مسجلة.</p>)}
        {notNotified === 0 && top.length === 0 && <p style={{color: '#4a6072'}}>لا توجد تنبيهات.</p>}
      </section>
    </div>
  </>;
}

function Students({theme: t, schoolId, onAdded, students, classes, cls, violations, studentWord, onOpen}: {theme: Theme; schoolId: string; onAdded: () => Promise<void>; students: Student[]; classes: Cls[]; cls: Map<string, Cls>; violations: Violation[]; studentWord: string; onOpen: (id: string) => void}) {
  const [q, setQ] = useState('');
  const [classId, setClassId] = useState('');
  const count = useMemo(() => { const m = new Map<string, number>(); violations.forEach(v => m.set(v.student_id, (m.get(v.student_id) ?? 0) + 1)); return m; }, [violations]);
  const rows = students.filter(s => (!classId || s.class_id === classId) && (!q.trim() || s.full_name.includes(q.trim())));
  const [adding, setAdding] = useState(false);
  const [nName, setNName] = useState('');
  const [nClass, setNClass] = useState('');
  const [nPhone, setNPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function add() {
    if (!nName.trim() || !nClass) return;
    const phone = nPhone.trim() ? normalizePhone(nPhone) : null;
    if (nPhone.trim() && !phone) { setMsg('رقم الجوال غير صحيح. مثال: 0501234567'); return; }
    setBusy(true); setMsg('');
    const db = supabase();
    const {data, error} = await db.from('students').insert({school_id: schoolId, class_id: nClass, full_name: nName.trim()}).select('id').single();
    if (error || !data) { setBusy(false); setMsg(error?.code === '23505' ? 'هذا الاسم موجود في الفصل نفسه.' : 'تعذر حفظ الطالب.'); return; }
    const saved = phone ? await db.rpc('set_guardian_phone', {p_student_id: data.id, p_phone: phone}) : null;
    await onAdded();
    setBusy(false); setNName(''); setNPhone(''); setMsg(`أُضيف ${studentWord}، ويظهر الآن عند المعلمين.${saved?.error ? ' لكن تعذر حفظ رقم الجوال، أضفه من صفحة الفصل.' : ''}`);
  }
  return (
    <section style={cardStyle}>
      <div style={{display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center'}}>
        <div><h2 style={{margin: 0, fontSize: 20}}>الطلاب</h2><small style={{color: '#4a6072'}}>بيانات الطلاب وأولياء الأمور</small></div>
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
          <Link href="/classes" style={{...btnStyle(t), display: 'inline-flex', alignItems: 'center', textDecoration: 'none'}}>لصق قائمة أسماء لفصل</Link>
          <button type="button" onClick={() => setAdding(a => !a)} style={btnStyle(t, true)}>+ إضافة طالب</button>
        </div>
      </div>
      {adding && (
        <div style={{background: '#f4f7f6', borderRadius: 12, padding: 12, marginTop: 12, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end'}}>
          <label>اسم {studentWord}<br/><input value={nName} onChange={e => setNName(e.target.value)} style={{...inputStyle, minWidth: 220}}/></label>
          <label>الفصل<br/>
            <select value={nClass} onChange={e => setNClass(e.target.value)} style={inputStyle}>
              <option value="">اختر الفصل</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}{c.stage ? ` — ${c.stage}` : ''}</option>)}
            </select>
          </label>
          <label>جوال ولي الأمر<br/><input inputMode="tel" placeholder="05xxxxxxxx" value={nPhone} onChange={e => setNPhone(e.target.value)} style={{...inputStyle, width: 140, direction: 'ltr'}}/></label>
          <button type="button" disabled={busy || !nName.trim() || !nClass} onClick={add} style={btnStyle(t, true)}>{busy ? 'جارٍ الحفظ...' : 'حفظ'}</button>
          <button type="button" onClick={() => setAdding(false)} style={btnStyle(t)}>إلغاء</button>
          {classes.length === 0 && <small style={{color: '#a12222', width: '100%'}}>أضف الفصول أولًا من «الفصول والطلاب».</small>}
        </div>
      )}
      {msg && <p role="status" style={{color: '#1d6f6b', fontWeight: 700}}>{msg}</p>}
      <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', margin: '12px 0'}}>
        <input placeholder={`بحث باسم ${studentWord}`} value={q} onChange={e => setQ(e.target.value)} style={inputStyle}/>
        <select value={classId} onChange={e => setClassId(e.target.value)} style={inputStyle}>
          <option value="">كل الفصول</option>
          {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <table style={tableStyle}>
        <thead><tr><th style={cellStyle}>الاسم</th><th style={cellStyle}>المرحلة</th><th style={cellStyle}>الفصل</th><th style={cellStyle}>جوال ولي الأمر</th><th style={cellStyle}>المخالفات</th><th style={cellStyle}/></tr></thead>
        <tbody>{rows.length === 0 ? <tr><td colSpan={6} style={cellStyle}>لا يوجد طلاب.</td></tr> : rows.slice(0, 500).map(s => (
          <tr key={s.id}><td style={cellStyle}><Link href={`/principal/student?id=${s.id}`} style={{color: t.primary, fontWeight: 700}}>{s.full_name}</Link></td><td style={cellStyle}>{cls.get(s.class_id)?.stage ?? ''}</td><td style={cellStyle}>{cls.get(s.class_id)?.name ?? ''}</td>
            <td style={{...cellStyle, direction: 'ltr', textAlign: 'right'}}>{s.guardian_phone ?? ''}</td><td style={cellStyle}>{count.get(s.id) ?? 0}</td>
            <td style={cellStyle}><button type="button" onClick={() => onOpen(s.id)} style={btnStyle(t)}>فتح السجل</button></td></tr>
        ))}</tbody>
      </table>
    </section>
  );
}

function AddViolation({theme: t, schoolId, students, cls, violations, studentWord, preselect, onSaved, onError}: {theme: Theme; schoolId: string; students: Student[]; cls: Map<string, Cls>; violations: Violation[]; studentWord: string; preselect: string; onSaved: (id: string) => void; onError: (e: string) => void}) {
  const [studentId, setStudentId] = useState(preselect);
  const [degree, setDegree] = useState<Degree>(1);
  const [violation, setViolation] = useState('');
  const [day, setDay] = useState(todayLocal());
  const [notes, setNotes] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const s = students.find(x => x.id === studentId);
  const c = s ? cls.get(s.class_id) : undefined;
  const stage = stageKey(c?.stage);
  const list = s ? VIOLATIONS[stage][degree] : [];
  useEffect(() => { setViolation(list[0] ?? ''); }, [studentId, degree]); // eslint-disable-line react-hooks/exhaustive-deps
  const occ = s && violation ? violations.filter(v => v.student_id === s.id && v.violation === violation).length + 1 : 0;
  const ded = occ ? calcDeduction(degree, occ) : 0;
  const proc = occ ? getProcedure(stage, degree, occ) : '';
  const matches = q.trim() ? students.filter(x => x.full_name.includes(q.trim())).slice(0, 30) : students.slice(0, 300);

  async function save() {
    if (!s || !violation) return;
    setBusy(true);
    const {data, error} = await supabase().from('student_violations').insert({
      school_id: schoolId, student_id: s.id, degree, violation, day, occurrence: occ, deduction: ded, procedure: proc, notes: notes.trim() || null,
    }).select('id').single();
    setBusy(false);
    if (error || !data) { onError(MISSING); return; }
    setNotes('');
    onSaved(data.id as string);
  }

  return (
    <section style={{...cardStyle, display: 'grid', gap: 12}}>
      <div><h2 style={{margin: 0, fontSize: 20}}>تسجيل مخالفة {studentWord}</h2><small style={{color: '#4a6072'}}>اختر {studentWord} ثم درجة المخالفة، وستظهر المخالفات التابعة لها</small></div>
      <label>{studentWord}<br/>
        <input placeholder="اكتب جزءًا من الاسم للبحث" value={q} onChange={e => setQ(e.target.value)} style={{...inputStyle, width: '100%', marginBottom: 6}}/>
        <select value={studentId} onChange={e => setStudentId(e.target.value)} style={{...inputStyle, width: '100%'}}>
          <option value="">اختر {studentWord}</option>
          {s && !matches.includes(s) && <option value={s.id}>{s.full_name} — {c?.name ?? ''}</option>}
          {matches.map(x => <option key={x.id} value={x.id}>{x.full_name} — {cls.get(x.class_id)?.name ?? ''}</option>)}
        </select>
      </label>
      <div style={{display: 'flex', gap: 10, flexWrap: 'wrap'}}>
        <label>المرحلة<br/><input readOnly value={s ? stage : ''} style={{...inputStyle, width: 120, background: '#f4f7f6'}}/></label>
        <label>درجة المخالفة<br/>
          <select value={degree} onChange={e => setDegree(Number(e.target.value) as Degree)} style={inputStyle}>
            {DEGREES.map(d => <option key={d} value={d}>{DEGREE_LABEL[d]}</option>)}
          </select>
        </label>
        <label>تاريخ الواقعة<br/><input type="date" value={day} onChange={e => setDay(e.target.value)} style={inputStyle}/></label>
      </div>
      <label>المخالفة<br/>
        <select value={violation} onChange={e => setViolation(e.target.value)} disabled={!s} style={{...inputStyle, width: '100%'}}>
          {list.map(v => <option key={v} value={v}>{v}</option>)}
        </select>
      </label>
      <label>ملاحظات<br/><textarea value={notes} maxLength={500} rows={2} onChange={e => setNotes(e.target.value)} style={{...inputStyle, width: '100%'}}/></label>

      <div style={{background: '#f4f7f6', borderRadius: 12, padding: 12}}>
        <b>المساعد الإجرائي:</b> <small>يعرض لك النظام قبل الحفظ التكرار المتوقع والحسم والإجراء الواجب حسب اللائحة 1447هـ.</small>
        {occ > 0 && (
          <div style={{borderRight: `5px solid ${t.primary}`, background: 'white', borderRadius: 10, padding: 12, marginTop: 10}}>
            <h3 style={{marginTop: 0, fontSize: 16}}>الإجراء والحسم قبل التسجيل</h3>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 8}}>
              <div><small>التكرار المتوقع</small><div><b>المرة {occ}</b></div></div>
              <div><small>الحسم لهذه المرة</small><div><b style={{color: ded ? '#a12222' : '#1f6b45'}}>{ded ? `حسم ${ded} درجة` : 'لا يوجد حسم في هذه المرة'}</b></div></div>
              <div><small>الجهة المسؤولة</small><div><b>{responsible(degree, occ)}</b></div></div>
            </div>
            <h4 style={{marginBottom: 4}}>الإجراء الواجب تنفيذه</h4>
            <ol style={{margin: 0}}>{procedureSteps(proc).map(x => <li key={x}>{x}</li>)}</ol>
            <small style={{color: '#4a6072'}}>يُحتسب التكرار لنفس المخالفة المسجلة على {studentWord}، ويُطبق الإجراء التالي عند تكرارها.</small>
          </div>
        )}
      </div>
      <button type="button" disabled={busy || !s || !violation} onClick={save} style={{...btnStyle(t, true), minHeight: 48}}>{busy ? 'جارٍ الحفظ...' : 'حفظ المخالفة'}</button>
    </section>
  );
}

function ViolationCard({theme: t, v, s, c, school, girls, onBack, onReferral, onWhatsapp, onNotified, onDelete}: {theme: Theme; v: Violation; s?: Student; c?: Cls; school?: string | null; girls: boolean; onBack: () => void; onReferral: () => void; onWhatsapp: () => void; onNotified: () => void; onDelete: () => void}) {
  const box: React.CSSProperties = {border: '1px solid #c9d4dc', borderRadius: 10, padding: 12, margin: '10px 0', lineHeight: 1.9};
  return (
    <section style={cardStyle}>
      <div className="no-print" style={{display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10}}>
        <button type="button" onClick={onBack} style={btnStyle(t)}>رجوع</button>
        <button type="button" onClick={onWhatsapp} style={btnStyle(t, true)}>إشعار ولي الأمر بالواتساب</button>
        <button type="button" onClick={() => window.print()} style={btnStyle(t)}>طباعة إشعار ولي الأمر</button>
        <button type="button" onClick={onReferral} style={btnStyle(t)}>تحويل للموجه الطلابي</button>
        {!v.notified && <button type="button" onClick={onNotified} style={btnStyle(t)}>تم إشعار ولي الأمر</button>}
        <span style={{flex: 1}}/>
        <button type="button" onClick={onDelete} style={{...btnStyle(t), color: '#a12222', borderColor: '#a12222'}}>حذف المخالفة</button>
      </div>
      <p className="no-print" style={{margin: 0, color: v.notified ? '#1f6b45' : '#a12222', fontWeight: 700}}>{v.notified ? 'تم إشعار ولي الأمر' : 'لم يُشعر ولي الأمر بعد'}</p>
      <PrintHeader school={school} title={`إشعار ولي أمر ${girls ? 'الطالبة' : 'الطالب'} بمشكلة سلوكية`}/>
      <p>المكرم ولي أمر {girls ? 'الطالبة' : 'الطالب'}: <b>{s?.full_name ?? ''}</b></p>
      <p>السلام عليكم ورحمة الله وبركاته،</p>
      <p>نحيطكم علمًا بأنه تم رصد مخالفة سلوكية، ونأمل منكم المتابعة والتعاون مع المدرسة بما يسهم في انضباط سلوك {girls ? 'ابنتكم' : 'ابنكم'}.</p>
      <div style={box}><b>المرحلة/الفصل:</b> {c?.stage ?? ''} — {c?.name ?? ''}<br/><b>التاريخ:</b> {v.day}<br/><b>درجة المخالفة:</b> {v.degree}<br/><b>التكرار:</b> {v.occurrence}</div>
      <div style={box}><b>المخالفة:</b><br/>{v.violation}{v.notes ? <><br/><small>{v.notes}</small></> : null}</div>
      <div style={box}><b>الإجراءات المتبعة حسب اللائحة:</b><br/>{v.procedure}</div>
      <div style={box}><b>الجهة المسؤولة عن الإجراء:</b> {responsible(v.degree, v.occurrence)}</div>
      <div style={box}><b>الحسم لهذه المرة:</b> {v.deduction} درجة</div>
      <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 60, marginTop: 30, lineHeight: 2.2}}>
        <div>{girls ? 'مديرة المدرسة' : 'مدير المدرسة'}<br/>الاسم: <PrincipalName fallback="......................"/><br/>التوقيع: ....................</div>
        <div>ولي الأمر<br/>الاسم: ......................<br/>التوقيع: ....................</div>
      </div>
    </section>
  );
}

function Reports({theme: t, violations, stu, cls, school, girls}: {theme: Theme; violations: Violation[]; stu: Map<string, Student>; cls: Map<string, Cls>; school?: string | null; girls: boolean}) {
  const [stage, setStage] = useState('');
  const [degree, setDegree] = useState('');
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(todayLocal());
  const rows = violations.filter(v => {
    const c = cls.get(stu.get(v.student_id)?.class_id ?? '');
    return (!stage || stageKey(c?.stage) === stage) && (!degree || String(v.degree) === degree) && (!from || v.day >= from) && (!to || v.day <= to);
  });
  const info = (v: Violation) => { const s = stu.get(v.student_id); const c = cls.get(s?.class_id ?? ''); return {s, c}; };
  function csv() {
    downloadCsv(`madar-violations-${todayLocal()}.csv`, [
      ['التاريخ', girls ? 'الطالبة' : 'الطالب', 'المرحلة', 'الفصل', 'الدرجة', 'المخالفة', 'التكرار', 'الحسم', 'إشعار ولي الأمر'],
      ...rows.map(v => { const {s, c} = info(v); return [v.day, s?.full_name ?? '', c?.stage ?? '', c?.name ?? '', v.degree, v.violation, v.occurrence, v.deduction, v.notified ? 'نعم' : 'لا']; }),
    ]);
  }
  return <>
    <section className="no-print" style={{...cardStyle, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end'}}>
      <label>المرحلة<br/><select value={stage} onChange={e => setStage(e.target.value)} style={inputStyle}><option value="">الكل</option>{STAGES.map(s => <option key={s}>{s}</option>)}</select></label>
      <label>الدرجة<br/><select value={degree} onChange={e => setDegree(e.target.value)} style={inputStyle}><option value="">الكل</option>{DEGREES.map(d => <option key={d}>{d}</option>)}</select></label>
      <label>من<br/><input type="date" value={from} onChange={e => setFrom(e.target.value)} style={inputStyle}/></label>
      <label>إلى<br/><input type="date" value={to} onChange={e => setTo(e.target.value)} style={inputStyle}/></label>
      <span style={{flex: 1}}/>
      <button type="button" onClick={csv} style={btnStyle(t)}>تصدير CSV</button>
      <button type="button" onClick={() => window.print()} style={btnStyle(t, true)}>طباعة</button>
    </section>
    <section style={cardStyle}>
      <PrintHeader school={school} title="سجل المخالفات السلوكية" subtitle={`${from || '…'} — ${to || '…'}`}/>
      <p style={{marginTop: 0}}>عدد المخالفات: <b>{rows.length}</b> — إجمالي الحسم: <b>{rows.reduce((a, v) => a + v.deduction, 0)}</b></p>
      <table style={tableStyle}>
        <thead><tr><th style={cellStyle}>التاريخ</th><th style={cellStyle}>{girls ? 'الطالبة' : 'الطالب'}</th><th style={cellStyle}>المرحلة</th><th style={cellStyle}>الفصل</th><th style={cellStyle}>الدرجة</th><th style={cellStyle}>المخالفة</th><th style={cellStyle}>التكرار</th><th style={cellStyle}>الحسم</th><th style={cellStyle}>ولي الأمر</th></tr></thead>
        <tbody>{rows.length === 0 ? <tr><td colSpan={9} style={cellStyle}>لا توجد مخالفات في هذه الفترة.</td></tr> : rows.map(v => { const {s, c} = info(v); return (
          <tr key={v.id}><td style={cellStyle}>{v.day}</td><td style={cellStyle}>{s?.full_name ?? ''}</td><td style={cellStyle}>{stageKey(c?.stage)}</td><td style={cellStyle}>{c?.name ?? ''}</td><td style={cellStyle}><Badge d={v.degree}/></td><td style={cellStyle}>{v.violation}</td><td style={cellStyle}>{v.occurrence}</td><td style={cellStyle}>{v.deduction}</td><td style={cellStyle}>{v.notified ? 'أُشعر' : '—'}</td></tr>
        ); })}</tbody>
      </table>
      <Signatures girls={girls} who={['deputy', 'admin']}/>
    </section>
  </>;
}
