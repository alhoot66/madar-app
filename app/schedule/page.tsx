'use client';
import {useEffect, useMemo, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';

const DAYS = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس'];
// أوقات الحصص (45 دقيقة).
const PERIODS = [['7:00', '7:45'], ['7:45', '8:30'], ['8:30', '9:15'], ['9:15', '10:00'], ['10:00', '10:45'], ['10:45', '11:30'], ['11:30', '12:15']];
const ar = (s: string) => s.replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

type Slot = {id: string; day: number; period: number; class_id: string; subject_id: string | null; classes: {name: string} | null; subjects: {name: string} | null};
type Assign = {class_id: string; subject_id: string; classes: {name: string} | null; subjects: {name: string} | null};
type Opt = {id: string; name: string};

// جدول الحصص الأسبوعي: اضغط أي خانة لتعيين الفصل والمادة.
export default function Schedule() {
  const {ready, profile, theme: t} = useSchool();
  const canManage = profile?.role === 'admin' || profile?.role === 'deputy';
  const [me, setMe] = useState('');
  const [slots, setSlots] = useState<Slot[]>([]);
  const [assigns, setAssigns] = useState<Assign[]>([]);
  const [allClasses, setAllClasses] = useState<Opt[]>([]);
  const [allSubjects, setAllSubjects] = useState<Opt[]>([]);
  const [edit, setEdit] = useState<{day: number; period: number} | null>(null);
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    const db = supabase();
    const {data: {user}} = await db.auth.getUser();
    if (!user) return;
    setMe(user.id);
    const [sl, as, cl, su] = await Promise.all([
      db.from('schedule_slots').select('id,day,period,class_id,subject_id,classes(name),subjects(name)').eq('teacher_id', user.id),
      db.from('teacher_assignments').select('class_id,subject_id,classes(name),subjects(name)').eq('teacher_id', user.id),
      db.from('classes').select('id,name').order('name'),
      db.from('subjects').select('id,name').order('name'),
    ]);
    if (sl.error) { setError('تعذر تحميل الجدول'); return; }
    setSlots((sl.data ?? []) as unknown as Slot[]);
    setAssigns((as.data ?? []) as unknown as Assign[]);
    setAllClasses(cl.data ?? []); setAllSubjects(su.data ?? []);
  }
  useEffect(() => { if (ready) load(); }, [ready]);

  const bySlot = useMemo(() => {
    const m = new Map<string, Slot>();
    for (const s of slots) m.set(`${s.day}-${s.period}`, s);
    return m;
  }, [slots]);

  // خيارات الفصل: للمعلم فصوله المسندة فقط، وللإدارة كل الفصول.
  const classOpts: Opt[] = canManage ? allClasses
    : [...new Map(assigns.map(a => [a.class_id, {id: a.class_id, name: a.classes?.name ?? ''}])).values()];
  const subjectOpts: Opt[] = canManage ? allSubjects
    : assigns.filter(a => a.class_id === classId).map(a => ({id: a.subject_id, name: a.subjects?.name ?? ''}));

  function open(day: number, period: number) {
    const cur = bySlot.get(`${day}-${period}`);
    setEdit({day, period}); setError('');
    setClassId(cur?.class_id ?? ''); setSubjectId(cur?.subject_id ?? '');
  }

  async function save() {
    if (!edit || !classId || !profile) return;
    setBusy(true); setError('');
    const {error} = await supabase().from('schedule_slots').upsert(
      {school_id: profile.school_id, teacher_id: me, day: edit.day, period: edit.period, class_id: classId, subject_id: subjectId || null},
      {onConflict: 'teacher_id,day,period'});
    setBusy(false);
    if (error) { setError('تعذر الحفظ. تأكد أن الفصل مسند إليك.'); return; }
    setEdit(null); load();
  }

  async function clear() {
    if (!edit) return;
    const cur = bySlot.get(`${edit.day}-${edit.period}`);
    if (cur) {
      const {error} = await supabase().from('schedule_slots').delete().eq('id', cur.id);
      if (error) { setError('تعذر المسح'); return; }
    }
    setEdit(null); load();
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  // الأحد = 0 ... الخميس = 4؛ الجمعة والسبت لا تُظلَّل.
  const jsDay = new Date().getDay();
  const today = jsDay <= 4 ? jsDay : -1;
  const field: React.CSSProperties = {padding: 12, borderRadius: 12, border: '1.5px solid #b9cbd8', fontFamily: 'inherit', fontSize: 16, width: '100%'};

  return (
    <main style={{maxWidth: 1000, margin: 'auto', padding: 16}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '18px 22px'}}>
        <h1 style={{margin: 0}}>جدول الحصص</h1>
        <p style={{margin: '6px 0 0'}}>اضغط أي خانة لتعيين الفصل والمادة</p>
      </div>

      <div style={{overflowX: 'auto', marginTop: 14, paddingBottom: 6}}>
        <div style={{display: 'grid', gridTemplateColumns: '74px repeat(7, minmax(92px, 1fr))', gap: 6, minWidth: 740}}>
          <div/>
          {PERIODS.map(([a, b], i) => (
            <div key={i} style={{background: t.header, color: 'white', borderRadius: 14, padding: '8px 4px', textAlign: 'center'}}>
              <div style={{fontSize: 22, fontWeight: 800}}>{ar(String(i + 1))}</div>
              <div style={{fontSize: 12, background: 'rgba(255,255,255,0.18)', borderRadius: 8, padding: '2px 0', marginTop: 4}}>{ar(a)}</div>
              <div style={{fontSize: 12, background: 'rgba(255,255,255,0.18)', borderRadius: 8, padding: '2px 0', marginTop: 3}}>{ar(b)}</div>
            </div>
          ))}
          {DAYS.map((d, di) => (
            <Row key={d} day={d} di={di} isToday={di === today} t={t} bySlot={bySlot} onOpen={open}/>
          ))}
        </div>
      </div>
      {slots.length === 0 && <p style={{color: '#4a6072'}}>{canManage ? 'جدولك فارغ. اضغط أي خانة لإضافة حصة.' : 'جدولك فارغ. إن لم تجد فصولك، اطلب من المدير إسنادها إليك أولًا.'}</p>}
      {error && !edit && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      <Link href="/dashboard" style={{display: 'block', marginTop: 16, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى اللوحة</Link>

      {edit && (
        <div role="dialog" aria-modal="true" aria-label="تعيين حصة" style={{position: 'fixed', inset: 0, background: 'rgba(40,20,40,0.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center'}}>
          <div style={{background: 'white', width: '100%', maxWidth: 520, borderRadius: '24px 24px 0 0', padding: '20px 22px 26px', display: 'grid', gap: 10}}>
            <h2 style={{margin: 0, color: t.day}}>{DAYS[edit.day]} — الحصة {ar(String(edit.period))}</h2>
            <select aria-label="الفصل" value={classId} onChange={e => { setClassId(e.target.value); setSubjectId(''); }} style={field}>
              <option value="">اختر الفصل</option>
              {classOpts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select aria-label="المادة" value={subjectId} onChange={e => setSubjectId(e.target.value)} disabled={!classId} style={field}>
              <option value="">{classId ? 'اختر المادة' : 'اختر الفصل أولًا'}</option>
              {subjectOpts.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            {classOpts.length === 0 && <p style={{margin: 0, color: '#a12222'}}>لا توجد فصول مسندة إليك بعد. اطلب من المدير إسنادها من قسم الإدارة.</p>}
            {error && <p role="alert" style={{margin: 0, color: '#a12222'}}>{error}</p>}
            <button type="button" disabled={busy || !classId} onClick={save} style={{height: 50, border: 0, borderRadius: 14, background: classId ? t.header : '#b9a3ad', color: 'white', fontFamily: 'inherit', fontSize: 16, fontWeight: 700}}>{busy ? 'جارٍ الحفظ' : 'حفظ'}</button>
            <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8}}>
              <button type="button" onClick={clear} style={{height: 44, borderRadius: 12, border: '1px solid #d5dee7', background: 'white', color: '#a12222', fontFamily: 'inherit', fontWeight: 700}}>مسح الحصة</button>
              <button type="button" onClick={() => setEdit(null)} style={{height: 44, borderRadius: 12, border: '1px solid #d5dee7', background: 'white', fontFamily: 'inherit', fontWeight: 700}}>إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Row({day, di, isToday, t, bySlot, onOpen}: {day: string; di: number; isToday: boolean; t: {day: string; header: string; soft: string}; bySlot: Map<string, Slot>; onOpen: (d: number, p: number) => void}) {
  return (
    <>
      <div style={{background: t.day, color: 'white', borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, minHeight: 72, outline: isToday ? `3px solid ${t.header}` : undefined, outlineOffset: 2}}>{day}</div>
      {PERIODS.map((_, pi) => {
        const s = bySlot.get(`${di}-${pi + 1}`);
        return (
          <button key={pi} type="button" onClick={() => onOpen(di, pi + 1)} aria-label={`${day} الحصة ${pi + 1}${s ? ': ' + (s.classes?.name ?? '') : ''}`}
            style={{background: 'white', border: `1.5px solid ${isToday ? t.header : '#e3dde3'}`, borderRadius: 14, minHeight: 72, padding: 6, fontFamily: 'inherit', cursor: 'pointer', color: t.day, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2}}>
            {s ? <><b style={{fontSize: 15}}>{s.classes?.name}</b><span style={{fontSize: 12, color: '#4a6072'}}>{s.subjects?.name ?? ''}</span></> : <span style={{color: '#cfc6cf', fontSize: 22}}>+</span>}
          </button>
        );
      })}
    </>
  );
}
