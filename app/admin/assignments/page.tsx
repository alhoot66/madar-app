'use client';
import {useEffect, useMemo, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {useAdmin} from '../../../lib/useAdmin';

type Member = {user_id: string; full_name: string; role: string; active: boolean; no_account?: boolean};
type ClassRow = {id: string; name: string};
type Subject = {id: string; name: string};
type Assignment = {id: string; teacher_id: string; class_id: string; subject_id: string};

const card: React.CSSProperties = {background: 'white', borderRadius: 16, boxShadow: '0 4px 14px rgba(74,15,36,0.07)'};
const COMMON_SUBJECTS = ['القرآن الكريم', 'الدراسات الإسلامية', 'لغتي', 'الرياضيات', 'العلوم', 'اللغة الإنجليزية', 'الدراسات الاجتماعية', 'المهارات الرقمية', 'التربية الفنية', 'التربية البدنية'];

export default function Assignments() {
  const {ready, profile, theme: t} = useAdmin();
  const girls = profile?.schools?.school_type === 'girls';
  const [teachers, setTeachers] = useState<Member[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [newSubject, setNewSubject] = useState('');
  const [pick, setPick] = useState<Record<string, {class_id: string; subject_id: string}>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [names, setNames] = useState(''); // معلمون بالاسم فقط، اسم في كل سطر
  const [msg, setMsg] = useState('');
  const [invited, setInvited] = useState<string[]>([]); // أسماء أصحاب رموز الدعوة الذين لم ينضموا

  async function load() {
    const db = supabase();
    const [m, c, s, a] = await Promise.all([
      db.from('profiles').select('*').order('full_name'), // * حتى لا يتعطل التحميل قبل تنفيذ 041 (عمود no_account)
      db.from('classes').select('id,name').order('name'),
      db.from('subjects').select('id,name').order('name'),
      db.from('teacher_assignments').select('id,teacher_id,class_id,subject_id'),
    ]);
    if (m.error || c.error || s.error || a.error) { setError('تعذر التحميل. تأكد من تنفيذ ملف 006 في Supabase.'); return; }
    setTeachers((m.data ?? []).filter(x => x.role === 'teacher'));
    setClasses(c.data ?? []);
    setSubjects(s.data ?? []);
    setAssignments(a.data ?? []);
    // من أُضيف برمز دعوة ولم ينضم بعد، وليس له اسم في التوزيع: نعرض زرًا لإضافته بالاسم.
    const inv = await db.from('teacher_invites').select('full_name,role').is('used_by', null);
    const norm = (n: string) => n.trim().replace(/\s+/g, ' ').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
    const have = new Set((m.data ?? []).map(x => norm(x.full_name)));
    setInvited([...new Set((inv.data ?? []).filter(x => (x.role ?? 'teacher') === 'teacher').map(x => x.full_name.trim()))].filter(n => n && !have.has(norm(n))));
  }
  useEffect(() => { if (ready) load(); }, [ready]);

  const className = useMemo(() => new Map(classes.map(c => [c.id, c.name])), [classes]);
  const subjectName = useMemo(() => new Map(subjects.map(s => [s.id, s.name])), [subjects]);

  async function addSubjects(names: string[]) {
    if (!profile) return;
    const existing = new Set(subjects.map(s => s.name));
    const rows = names.map(n => n.trim()).filter(n => n && !existing.has(n)).map(name => ({school_id: profile.school_id, name}));
    if (rows.length === 0) { setError('المادة موجودة من قبل'); return; }
    setBusy(true); setError('');
    const {error} = await supabase().from('subjects').upsert(rows, {onConflict: 'school_id,name', ignoreDuplicates: true});
    setBusy(false);
    if (error) setError('تعذر إضافة المادة'); else { setNewSubject(''); load(); }
  }

  async function removeSubject(s: Subject) {
    const used = assignments.filter(a => a.subject_id === s.id).length;
    if (!confirm(used ? `حذف مادة ${s.name}؟ سيُلغى إسنادها (${used}) للمعلمين.` : `حذف مادة ${s.name}؟`)) return;
    const {error} = await supabase().from('subjects').delete().eq('id', s.id);
    if (error) setError('تعذر حذف المادة. قد تكون لها درجات مسجلة.'); else load();
  }

  async function assign(teacherId: string) {
    if (!profile) return;
    const p = pick[teacherId];
    if (!p?.class_id || !p?.subject_id) { setError('اختر الفصل والمادة'); return; }
    if (assignments.some(a => a.teacher_id === teacherId && a.class_id === p.class_id && a.subject_id === p.subject_id)) { setError('هذا الإسناد موجود من قبل'); return; }
    setBusy(true); setError('');
    const {error} = await supabase().from('teacher_assignments').insert({school_id: profile.school_id, teacher_id: teacherId, ...p});
    setBusy(false);
    if (error) setError('تعذر الإسناد'); else { setPick(x => ({...x, [teacherId]: {class_id: p.class_id, subject_id: ''}})); load(); }
  }

  async function addNames(given?: string[]) {
    const list = given ?? names.split(/\r?\n|،|,/).map(n => n.trim()).filter(Boolean);
    if (list.length === 0) { setError('اكتب اسمًا واحدًا على الأقل'); return; }
    setBusy(true); setError(''); setMsg('');
    const {data, error} = await supabase().rpc('add_teacher_records', {p_names: list});
    setBusy(false);
    if (error) { setError(/add_teacher_records|function/i.test(error.message) ? 'نفّذ ملف 041 في Supabase أولًا (ضمن madar-principal-all.sql).' : error.message); return; }
    if (!given) setNames('');
    setMsg(data ? `أُضيف ${data} ${girls ? 'معلمة' : 'معلم'}` : 'الأسماء موجودة من قبل');
    load();
  }

  async function link(record: Member, userId: string) {
    const target = teachers.find(x => x.user_id === userId);
    if (!target || !confirm(`ربط «${record.full_name}» بحساب «${target.full_name}»؟ ينتقل إليه الإسناد والجدول.`)) return;
    setBusy(true); setError('');
    const {error} = await supabase().rpc('link_teacher_record', {p_record: record.user_id, p_user: userId});
    setBusy(false);
    if (error) setError(error.message); else load();
  }

  async function removeRecord(m: Member) {
    if (!confirm(`حذف «${m.full_name}»؟ يُحذف إسناده وحصصه في الجدول.`)) return;
    const {error} = await supabase().rpc('remove_member', {p_user_id: m.user_id});
    if (error) setError(error.message); else load();
  }

  async function unassign(a: Assignment) {
    const {error} = await supabase().from('teacher_assignments').delete().eq('id', a.id);
    if (error) setError('تعذر إلغاء الإسناد'); else load();
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const input: React.CSSProperties = {width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', fontSize: 15};
  const smallBtn: React.CSSProperties = {minHeight: 40, padding: '0 14px', borderRadius: 10, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'};
  const chip: React.CSSProperties = {display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 999, background: t.soft, fontSize: 14};
  const x: React.CSSProperties = {border: 0, background: 'none', color: '#a12222', fontSize: 16, cursor: 'pointer', padding: 0, lineHeight: 1};
  const accounts = teachers.filter(x => !x.no_account); // معلمون انضموا بحساب، للربط اليدوي
  const missingCommon = COMMON_SUBJECTS.filter(n => !subjects.some(s => s.name === n));

  return (
    <main style={{maxWidth: 620, margin: 'auto', padding: 20}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0, fontSize: 24}}>توزيع الفصول والمواد</h1>
        <p style={{margin: '6px 0 0'}}>{girls ? 'كل معلمة ترى فقط الفصول المسندة إليها' : 'كل معلم يرى فقط الفصول المسندة إليه'}</p>
      </div>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      {msg && <p role="status" style={{color: '#1d6b3a'}}>{msg}</p>}

      <section style={{...card, marginTop: 18, padding: 16, display: 'grid', gap: 12}}>
        <b>المواد</b>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
          {subjects.length === 0 && <small style={{color: '#4a6072'}}>لا توجد مواد بعد.</small>}
          {subjects.map(s => <span key={s.id} style={chip}>{s.name}<button type="button" aria-label={`حذف ${s.name}`} onClick={() => removeSubject(s)} style={x}>×</button></span>)}
        </div>
        <form onSubmit={e => { e.preventDefault(); addSubjects([newSubject]); }} style={{display: 'flex', gap: 8}}>
          <input required placeholder="اسم المادة" value={newSubject} onChange={e => setNewSubject(e.target.value)} style={{...input, flex: 1}}/>
          <button disabled={busy} style={{...smallBtn, border: 0, background: t.primary, color: 'white'}}>إضافة</button>
        </form>
        {missingCommon.length > 0 && <button type="button" disabled={busy} onClick={() => addSubjects(missingCommon)} style={{...smallBtn, justifySelf: 'start', border: `1px solid ${t.primary}`, background: 'white', color: t.primary}}>إضافة المواد الشائعة ({missingCommon.length})</button>}
      </section>

      <h2 style={{fontSize: 15, color: '#4a6072', margin: '22px 4px 8px'}}>{girls ? 'المعلمات' : 'المعلمون'}</h2>
      {classes.length === 0 && <p style={{color: '#4a6072'}}>أضف الفصول أولًا من صفحة <Link href="/classes" style={{color: t.primary}}>الفصول والطلاب</Link>.</p>}
      {invited.length > 0 && (
        <section style={{...card, padding: 16, display: 'grid', gap: 10, marginBottom: 12, border: `2px solid ${t.primary}`}}>
          <b>{invited.length} {girls ? 'معلمة أُضيفت' : 'معلم أُضيفوا'} برمز دعوة ولم {girls ? 'ينضممن' : 'ينضموا'} بعد</b>
          <small style={{color: '#4a6072'}}>{invited.join('، ')}</small>
          <button type="button" disabled={busy} onClick={() => addNames(invited)} style={{...smallBtn, justifySelf: 'start', border: 0, background: t.primary, color: 'white'}}>أضفهم للتوزيع والجدول الآن</button>
        </section>
      )}
      <section style={{...card, padding: 16, display: 'grid', gap: 10, marginBottom: 12}}>
        <b>إضافة {girls ? 'معلمات' : 'معلمين'} بالاسم فقط</b>
        <small style={{color: '#4a6072'}}>بدون حساب ولا رمز دعوة، لبناء التوزيع والجدول الآن. اكتب اسمًا في كل سطر. وحين {girls ? 'تنضم المعلمة' : 'ينضم المعلم'} لاحقًا بالاسم نفسه ينتقل إليه إسناده وجدوله تلقائيًا.</small>
        <textarea rows={4} placeholder={'مثال:\nسالم زبران الحارثي\nبريك محمد بريك القرني'} value={names} onChange={e => setNames(e.target.value)} style={{...input, resize: 'vertical'}}/>
        <button type="button" disabled={busy} onClick={() => addNames()} style={{...smallBtn, justifySelf: 'start', border: 0, background: t.primary, color: 'white'}}>إضافة الأسماء</button>
      </section>
      {teachers.length === 0 && <p style={{color: '#4a6072'}}>لا يوجد {girls ? 'معلمات' : 'معلمون'} بعد. اكتب الأسماء في المربع أعلاه، أو أضف الحسابات من صفحة <Link href="/admin/teachers" style={{color: t.primary}}>{girls ? 'المعلمات' : 'المعلمون'}</Link>.</p>}
      <div style={{display: 'grid', gap: 12}}>
        {teachers.map(m => {
          const mine = assignments.filter(a => a.teacher_id === m.user_id);
          const p = pick[m.user_id] ?? {class_id: '', subject_id: ''};
          return (
            <div key={m.user_id} style={{...card, padding: 14, display: 'grid', gap: 10, opacity: m.active ? 1 : 0.65}}>
              <div style={{display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap'}}>
                <b style={{flex: 1}}>{m.full_name}{!m.active && <small style={{color: '#a12222'}}> (موقوف)</small>}{m.no_account && <small style={{color: '#4a6072', fontWeight: 400}}> (بالاسم فقط — بدون حساب)</small>}</b>
                {m.no_account && accounts.length > 0 && (
                  <select aria-label="ربط بحساب" value="" disabled={busy} onChange={e => e.target.value && link(m, e.target.value)} style={{...input, width: 'auto', padding: 6, fontSize: 13}}>
                    <option value="">ربط بحساب…</option>
                    {accounts.map(x => <option key={x.user_id} value={x.user_id}>{x.full_name}</option>)}
                  </select>
                )}
                {m.no_account && <button type="button" aria-label={`حذف ${m.full_name}`} onClick={() => removeRecord(m)} style={x}>×</button>}
              </div>
              <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
                {mine.length === 0 && <small style={{color: '#a12222'}}>لا يوجد إسناد — لن {girls ? 'ترى' : 'يرى'} أي فصل</small>}
                {mine.map(a => <span key={a.id} style={chip}>{className.get(a.class_id)} — {subjectName.get(a.subject_id)}<button type="button" aria-label="إلغاء الإسناد" onClick={() => unassign(a)} style={x}>×</button></span>)}
              </div>
              {classes.length > 0 && subjects.length > 0 && (
                <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
                  <select aria-label="الفصل" value={p.class_id} onChange={e => setPick(x => ({...x, [m.user_id]: {...p, class_id: e.target.value}}))} style={{...input, flex: 1, minWidth: 120}}>
                    <option value="">الفصل</option>
                    {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <select aria-label="المادة" value={p.subject_id} onChange={e => setPick(x => ({...x, [m.user_id]: {...p, subject_id: e.target.value}}))} style={{...input, flex: 1, minWidth: 120}}>
                    <option value="">المادة</option>
                    {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <button type="button" disabled={busy} onClick={() => assign(m.user_id)} style={{...smallBtn, border: 0, background: t.primary, color: 'white'}}>إسناد</button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <Link href="/admin" style={{display: 'block', marginTop: 24, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى قسم الإدارة</Link>
    </main>
  );
}
