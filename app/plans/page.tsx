'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';

const DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
type Day = {day: number; hijri_date: string; topic: string; objectives: string; homework: string; notes: string};
const empty = (day: number): Day => ({day, hijri_date: '', topic: '', objectives: '', homework: '', notes: ''});
type Lesson = {grade: string; subject: string; track: string; track_order: number; unit: string; lesson_no: number; title: string};
type ImportRow = Partial<Day> & {week: number; day: number};

// الخطة التعليمية الأسبوعية: موضوع الدرس والأهداف والواجب لكل يوم.
export default function Plans() {
  const {ready, profile, theme: t} = useSchool();
  const [me, setMe] = useState('');
  const [group, setGroup] = useState('');
  const [week, setWeek] = useState(1);
  const [days, setDays] = useState<Day[]>(DAYS.map((_, i) => empty(i)));
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [importText, setImportText] = useState('');
  const [busy, setBusy] = useState(false);
  const [catalog, setCatalog] = useState<Lesson[]>([]);
  const [setKey, setSetKey] = useState('');

  useEffect(() => {
    try { setGroup(localStorage.getItem('madar_plan_group') || ''); } catch {}
    try { setSetKey(localStorage.getItem('madar_plan_set') || ''); } catch {}
    supabase().auth.getUser().then(({data: {user}}) => setMe(user?.id ?? ''));
    supabase().from('curriculum_lessons').select('grade,subject,track,track_order,unit,lesson_no,title').order('track_order').order('lesson_no')
      .then(({data}) => setCatalog((data ?? []) as Lesson[]));
  }, []);

  async function load() {
    if (!me) return;
    setError('');
    const {data, error} = await supabase().from('lesson_plan_days').select('day,hijri_date,topic,objectives,homework,notes')
      .eq('teacher_id', me).eq('group_label', group).eq('week', week);
    if (error) { setError('تعذر تحميل الخطة'); return; }
    const map = new Map((data ?? []).map(r => [r.day, r as Day]));
    setDays(DAYS.map((_, i) => map.get(i) ?? empty(i)));
  }
  useEffect(() => { if (ready) load(); }, [ready, me, group, week]);

  function setField(i: number, k: keyof Day, v: string) {
    setDays(ds => ds.map(d => d.day === i ? {...d, [k]: v} : d));
  }

  async function saveWeek() {
    if (!profile || !me) return;
    setBusy(true); setError(''); setMsg('');
    try { localStorage.setItem('madar_plan_group', group); } catch {}
    const rows = days.filter(d => d.topic || d.objectives || d.homework || d.notes || d.hijri_date)
      .map(d => ({school_id: profile.school_id, teacher_id: me, group_label: group.trim(), week, ...d}));
    const {error} = rows.length ? await supabase().from('lesson_plan_days').upsert(rows, {onConflict: 'teacher_id,group_label,week,day'}) : {error: null};
    setBusy(false);
    if (error) { setError('تعذر الحفظ. حاول مرة أخرى.'); return; }
    setMsg(`تم حفظ الأسبوع ${week}`);
  }

  async function doImport() {
    if (!profile || !me) return;
    setError(''); setMsg('');
    let rows: ImportRow[];
    try { rows = JSON.parse(importText); if (!Array.isArray(rows)) throw 0; } catch { setError('الصيغة غير صحيحة: الصق قائمة JSON كما في الملف الجاهز.'); return; }
    const bad = rows.find(r => !Number.isInteger(r.week) || r.week < 1 || r.week > 40 || !Number.isInteger(r.day) || r.day < 0 || r.day > 4);
    if (bad) { setError('في الملف أسبوع أو يوم غير صحيح.'); return; }
    setBusy(true);
    const payload = rows.map(r => ({school_id: profile.school_id, teacher_id: me, group_label: group.trim(), week: r.week, day: r.day,
      hijri_date: r.hijri_date ?? '', topic: r.topic ?? '', objectives: r.objectives ?? '', homework: r.homework ?? '', notes: r.notes ?? ''}));
    const {error} = await supabase().from('lesson_plan_days').upsert(payload, {onConflict: 'teacher_id,group_label,week,day'});
    setBusy(false);
    if (error) { setError('تعذر الاستيراد.'); return; }
    try { localStorage.setItem('madar_plan_group', group); } catch {}
    setMsg(`تم استيراد ${payload.length} يوم`); setImportText(''); load();
  }

  const sets = [...new Set(catalog.map(c => `${c.grade}|${c.subject}`))];
  const chosen = catalog.filter(c => `${c.grade}|${c.subject}` === setKey);
  const tracks = [...new Set(chosen.map(c => c.track))];
  function pick(i: number, v: string) {
    const c = chosen.find(x => `${x.track}|${x.lesson_no}` === v);
    if (!c) return;
    setField(i, 'topic', `${c.unit}: ${c.title}`);
  }
  function chooseSet(v: string) {
    setSetKey(v);
    try { localStorage.setItem('madar_plan_set', v); } catch {}
    const [g] = v.split('|'); if (g && !group.trim()) setGroup(g);
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const field: React.CSSProperties = {padding: 10, borderRadius: 10, border: '1.5px solid #b9cbd8', fontFamily: 'inherit', fontSize: 15, width: '100%', boxSizing: 'border-box'};
  const lab: React.CSSProperties = {fontSize: 13, color: '#4a6072', fontWeight: 700};
  return (
    <main style={{maxWidth: 760, margin: 'auto', padding: 16}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '18px 22px'}}>
        <h1 style={{margin: 0}}>الخطة التعليمية</h1>
        <p style={{margin: '6px 0 0'}}>موضوع الدرس والأهداف والواجب لكل يوم</p>
      </div>

      <div className="no-print" style={{display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', margin: '14px 0'}}>
        <input aria-label="الصف" placeholder="الصف (مثل: الثالث متوسط)" value={group} onChange={e => setGroup(e.target.value)} style={{...field, flex: 1, minWidth: 180, width: 'auto'}}/>
        <button type="button" onClick={() => setWeek(w => Math.max(1, w - 1))} style={{minHeight: 42, padding: '0 14px', borderRadius: 10, border: '1px solid #d5dee7', background: 'white', fontFamily: 'inherit', fontWeight: 700}}>السابق</button>
        <b>الأسبوع {week}</b>
        <button type="button" onClick={() => setWeek(w => Math.min(40, w + 1))} style={{minHeight: 42, padding: '0 14px', borderRadius: 10, border: '1px solid #d5dee7', background: 'white', fontFamily: 'inherit', fontWeight: 700}}>التالي</button>
      </div>

      {sets.length > 0 && (
        <div className="no-print" style={{margin: '0 0 12px'}}>
          <select aria-label="المنهج" value={setKey} onChange={e => chooseSet(e.target.value)} style={{...field, background: 'white'}}>
            <option value="">اختر المنهج لتظهر قائمة الدروس (اختياري)</option>
            {sets.map(k => <option key={k} value={k}>{k.replace('|', ' — ')}</option>)}
          </select>
        </div>
      )}

      <div style={{display: 'grid', gap: 10}}>
        {days.map(d => (
          <section key={d.day} style={{background: 'white', borderRadius: 16, padding: '12px 14px', borderInlineStart: `6px solid ${t.header}`, display: 'grid', gap: 6, breakInside: 'avoid'}}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8}}>
              <b style={{color: t.day, fontSize: 17}}>{DAYS[d.day]}</b>
              <input aria-label={`تاريخ ${DAYS[d.day]}`} placeholder="التاريخ ١٠-٣-١٤٤٨" value={d.hijri_date} onChange={e => setField(d.day, 'hijri_date', e.target.value)} style={{...field, width: 170}}/>
            </div>
            {chosen.length > 0 && (
              <select className="no-print" aria-label={`اختر درس ${DAYS[d.day]} من المنهج`} value="" onChange={e => pick(d.day, e.target.value)} style={{...field, background: '#f7f4f7'}}>
                <option value="">اختر الدرس من المنهج</option>
                {tracks.map(tr => (
                  <optgroup key={tr} label={tr}>
                    {chosen.filter(c => c.track === tr).map(c => <option key={`${c.track}|${c.lesson_no}`} value={`${c.track}|${c.lesson_no}`}>{c.lesson_no}. {c.title}</option>)}
                  </optgroup>
                ))}
              </select>
            )}
            <label style={lab}>موضوع الدرس<textarea rows={2} value={d.topic} onChange={e => setField(d.day, 'topic', e.target.value)} style={field}/></label>
            <label style={lab}>أهداف التعلم<textarea rows={2} value={d.objectives} onChange={e => setField(d.day, 'objectives', e.target.value)} style={field}/></label>
            <label style={lab}>الواجبات المنزلية<textarea rows={2} value={d.homework} onChange={e => setField(d.day, 'homework', e.target.value)} style={field}/></label>
            <label style={lab}>ملاحظات<textarea rows={1} value={d.notes} onChange={e => setField(d.day, 'notes', e.target.value)} style={field}/></label>
          </section>
        ))}
      </div>

      <div className="no-print">
        <div style={{display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8, marginTop: 14}}>
          <button type="button" disabled={busy} onClick={saveWeek} style={{height: 52, border: 0, borderRadius: 14, background: t.header, color: 'white', fontFamily: 'inherit', fontSize: 17, fontWeight: 700}}>{busy ? 'جارٍ الحفظ' : 'حفظ الأسبوع'}</button>
          <button type="button" onClick={() => window.print()} style={{height: 52, borderRadius: 14, border: `1.5px solid ${t.header}`, background: 'white', color: t.header, fontFamily: 'inherit', fontSize: 16, fontWeight: 700}}>طباعة / PDF</button>
        </div>
        {msg && <p role="status" style={{color: '#1d6f6b'}}>{msg}</p>}
        {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}

        <details style={{marginTop: 18, background: 'white', borderRadius: 16, padding: '12px 14px'}}>
          <summary style={{fontWeight: 700}}>استيراد خطة جاهزة (JSON)</summary>
          <p style={{fontSize: 14}}>اكتب الصف أعلاه ثم الصق قائمة الأيام. يُحدَّث اليوم الموجود ولا يُكرَّر.</p>
          <textarea aria-label="JSON" rows={6} value={importText} onChange={e => setImportText(e.target.value)} style={{...field, direction: 'ltr'}} placeholder='[{"week":1,"day":0,"hijri_date":"١٠-٣-١٤٤٨","topic":"..."}]'/>
          <button type="button" disabled={busy || !importText.trim() || !group.trim()} onClick={doImport} style={{marginTop: 8, height: 46, padding: '0 18px', borderRadius: 12, border: 0, background: t.primary, color: 'white', fontFamily: 'inherit', fontWeight: 700}}>استيراد</button>
        </details>
        <Link href="/dashboard" style={{display: 'block', marginTop: 16, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى اللوحة</Link>
      </div>
      <style>{'@media print{.no-print{display:none!important}body{background:white}}'}</style>
    </main>
  );
}
