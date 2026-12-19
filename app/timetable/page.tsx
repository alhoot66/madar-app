'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';
import {WEEKDAYS} from '../../lib/schedule';
import {activeStages, periodName, periodTime, stageIndex, stagePeriods, useBell} from '../../lib/bell';

type Cls = {id: string; name: string; stage?: string | null};
type Slot = {weekday: number; period: number; class_id: string};
const key = (d: number, p: number) => `${d}-${p}`;

// جدول حصص المعلم: اختر الفصل لكل حصة، ويُحفظ فور الاختيار.
export default function Timetable() {
  const {ready, profile, theme: t} = useSchool();
  const {settings} = useBell();
  const stages = activeStages(settings);
  const [classes, setClasses] = useState<Cls[]>([]);
  const [grid, setGrid] = useState<Record<string, string>>({});
  const [blocked, setBlocked] = useState<Set<string>>(new Set()); // حصص حجزتها الإدارة
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ready) return;
    (async () => {
      const db = supabase();
      const {data: {user}} = await db.auth.getUser();
      const [c, s, b] = await Promise.all([
        db.from('classes').select('id,name,stage').order('name'),
        db.from('timetable').select('weekday,period,class_id').eq('teacher_id', user?.id ?? ''),
        db.from('teacher_blocked_periods').select('weekday,period').eq('teacher_id', user?.id ?? ''),
      ]);
      if (!b.error) setBlocked(new Set((b.data ?? []).map(r => key(r.weekday, r.period)))); // اختياري قبل migration 024
      if (c.error) { setError('تعذر تحميل الفصول'); return; }
      if (s.error) { setError('تعذر تحميل الجدول. تأكد من تنفيذ ملف 011_timetable.sql في Supabase.'); return; }
      setClasses(c.data ?? []);
      const g: Record<string, string> = {};
      for (const r of (s.data ?? []) as Slot[]) g[key(r.weekday, r.period)] = r.class_id;
      setGrid(g);
    })();
  }, [ready]);

  async function pick(day: number, period: number, classId: string) {
    if (!profile) return;
    setError(''); setMsg('');
    const db = supabase();
    const {data: {user}} = await db.auth.getUser();
    if (!user) { setError('تعذر التحقق من الحساب'); return; }
    if (!classId) {
      const {error} = await db.from('timetable').delete().eq('teacher_id', user.id).eq('weekday', day).eq('period', period);
      if (error) { setError('تعذر مسح الحصة'); return; }
    } else {
      const {error} = await db.from('timetable').upsert({school_id: profile.school_id, teacher_id: user.id, class_id: classId, weekday: day, period}, {onConflict: 'teacher_id,weekday,period'});
      if (error) { setError('تعذر حفظ الحصة'); return; }
    }
    setGrid(g => { const n = {...g}; if (classId) n[key(day, period)] = classId; else delete n[key(day, period)]; return n; });
    setMsg('تم الحفظ');
  }

  // مراحل فصول المعلم فقط، فتظهر أوقات حصصه هو (يختلف مكان الفسحة بين المراحل)
  const myStages = (() => {
    const used = new Set(Object.values(grid).map(cid => stageIndex(stages, classes.find(c => c.id === cid)?.stage)));
    return used.size ? stages.filter((_, i) => used.has(i)) : stages;
  })();
  const PERIODS = stagePeriods(myStages[0] ?? stages[0]);
  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const th: React.CSSProperties = {padding: '8px 6px', background: t.soft, fontSize: 14, position: 'sticky', top: 0};
  return (
    <main style={{maxWidth: 820, margin: 'auto', padding: 20}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0}}>جدول حصصي</h1>
        <p style={{margin: '6px 0 0'}}>اختر الفصل لكل حصة مرة واحدة، فتظهر حصصك في شاشة «اليوم».</p>
      </div>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      {msg && <p role="status" style={{color: '#1d6f6b'}}>{msg}</p>}
      <div style={{overflowX: 'auto', marginTop: 14, background: 'white', borderRadius: 16, padding: 8}}>
        <table style={{borderCollapse: 'separate', borderSpacing: 4, width: '100%', minWidth: 620}}>
          <thead>
            <tr><th style={th}>الحصة</th>{WEEKDAYS.map(d => <th key={d} style={th}>{d}</th>)}</tr>
          </thead>
          <tbody>
            {PERIODS.map(p => (
              <tr key={p.n}>
                <th style={{...th, position: 'static'}} scope="row">{periodName(p.n)}<br/><small style={{fontWeight: 400, direction: 'ltr', display: 'inline-block'}}>{periodTime(myStages, p.n)}</small></th>
                {WEEKDAYS.map((d, di) => (
                  <td key={d}>
                    {blocked.has(key(di, p.n)) && !grid[key(di, p.n)] ? (
                      <div style={{minHeight: 40, borderRadius: 10, background: '#e9e9e9', color: '#555', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700}}>🔒 محجوز</div>
                    ) : <select aria-label={`${d} الحصة ${p.n}`} value={grid[key(di, p.n)] ?? ''} onChange={e => pick(di, p.n, e.target.value)}
                      style={{width: '100%', minHeight: 40, borderRadius: 10, border: '1px solid #b9cbd8', background: grid[key(di, p.n)] ? t.soft : 'white', fontFamily: 'inherit', fontSize: 14}}>
                      <option value="">—</option>
                      {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{fontSize: 14, color: '#4a6072'}}>أوقات الحصص تضبطها الإدارة من «الجرس المدرسي».</p>
      <Link href="/today" style={{display: 'block', marginTop: 16, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى اليوم</Link>
    </main>
  );
}
