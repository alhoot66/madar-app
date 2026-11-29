'use client';
import {useEffect, useMemo, useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';

const DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
const toEn = (s: string) => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
// تاريخ هجري (أم القرى) بصيغة d-m-y بالأرقام اللاتينية للمطابقة مع تاريخ الخطة.
function hijriKey(date: Date) {
  const p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {day: 'numeric', month: 'numeric', year: 'numeric'}).formatToParts(date);
  const g = (t: string) => p.find(x => x.type === t)?.value ?? '';
  return `${g('day')}-${g('month')}-${g('year')}`;
}
const normKey = (s: string) => toEn(s).replace(/[^\d]+/g, '-').replace(/^-|-$/g, '').split('-').map(n => String(Number(n))).join('-');

type Teacher = {user_id: string; full_name: string; role: string};
type Slot = {teacher_id: string; day: number; period: number; classes: {name: string} | null; subjects: {name: string} | null};
type Plan = {teacher_id: string; group_label: string; hijri_date: string; topic: string; day: number};

// لوحة المدير: كل المعلمين وحصصهم وعناوين دروسهم ليوم محدد.
export default function Overview() {
  const {ready, profile, theme: t} = useSchool();
  const router = useRouter();
  const jsDay = new Date().getDay();
  const [day, setDay] = useState(jsDay <= 4 ? jsDay : 0);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [error, setError] = useState('');
  const isManager = profile?.role === 'admin' || profile?.role === 'deputy';

  useEffect(() => {
    if (!ready) return;
    if (!isManager) { router.replace('/dashboard'); return; }
    (async () => {
      const db = supabase();
      const [p, s, l] = await Promise.all([
        db.from('profiles').select('user_id,full_name,role,active').eq('active', true).order('full_name'),
        db.from('schedule_slots').select('teacher_id,day,period,classes(name),subjects(name)'),
        db.from('lesson_plan_days').select('teacher_id,group_label,hijri_date,topic,day'),
      ]);
      if (p.error || s.error || l.error) { setError('تعذر تحميل البيانات'); return; }
      setTeachers((p.data ?? []) as Teacher[]);
      setSlots((s.data ?? []) as unknown as Slot[]);
      setPlans((l.data ?? []) as Plan[]);
    })();
  }, [ready, isManager, router]);

  // تاريخ اليوم المختار ضمن الأسبوع الحالي.
  const dateKey = useMemo(() => {
    const d = new Date(); const cur = d.getDay() <= 4 ? d.getDay() : 0;
    d.setDate(d.getDate() + (day - cur));
    return hijriKey(d);
  }, [day]);

  const rows = useMemo(() => teachers.map(tc => {
    const mine = slots.filter(s => s.teacher_id === tc.user_id && s.day === day);
    const byPeriod = new Map(mine.map(s => [s.period, s]));
    const topics = plans.filter(p => p.teacher_id === tc.user_id && p.hijri_date && normKey(p.hijri_date) === dateKey && p.topic);
    return {tc, byPeriod, topics, hasSchedule: slots.some(s => s.teacher_id === tc.user_id)};
  }), [teachers, slots, plans, day, dateKey]);

  if (!ready || !isManager) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const cell: React.CSSProperties = {padding: '8px 6px', borderBottom: '1px solid #ece6ec', textAlign: 'center', fontSize: 13, verticalAlign: 'top'};
  return (
    <main style={{maxWidth: 1100, margin: 'auto', padding: 16}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '18px 22px'}}>
        <h1 style={{margin: 0}}>متابعة المعلمين</h1>
        <p style={{margin: '6px 0 0'}}>حصص كل معلم وعنوان درسه ليوم {DAYS[day]}</p>
      </div>

      <div role="tablist" style={{display: 'flex', gap: 6, margin: '14px 0', flexWrap: 'wrap'}}>
        {DAYS.map((d, i) => (
          <button key={d} role="tab" aria-selected={day === i} onClick={() => setDay(i)}
            style={{minHeight: 42, padding: '0 16px', borderRadius: 12, border: `1.5px solid ${t.header}`, background: day === i ? t.header : 'white', color: day === i ? 'white' : t.header, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'}}>{d}</button>
        ))}
      </div>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}

      <div style={{overflowX: 'auto', background: 'white', borderRadius: 16}}>
        <table style={{width: '100%', borderCollapse: 'collapse', minWidth: 860}}>
          <thead>
            <tr style={{background: t.soft, color: t.day}}>
              <th style={{...cell, textAlign: 'start', minWidth: 130}}>المعلم</th>
              {[1, 2, 3, 4, 5, 6, 7].map(n => <th key={n} style={cell}>{n}</th>)}
              <th style={{...cell, minWidth: 200}}>عنوان الدرس اليوم</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({tc, byPeriod, topics, hasSchedule}) => (
              <tr key={tc.user_id}>
                <td style={{...cell, textAlign: 'start', fontWeight: 700}}>{tc.full_name}{!hasSchedule && <div style={{fontWeight: 400, color: '#a06a00', fontSize: 12}}>لم يُدخل جدوله</div>}</td>
                {[1, 2, 3, 4, 5, 6, 7].map(n => {
                  const s = byPeriod.get(n);
                  return <td key={n} style={cell}>{s ? <><b>{s.classes?.name}</b><div style={{color: '#4a6072'}}>{s.subjects?.name ?? ''}</div></> : <span style={{color: '#cfc6cf'}}>—</span>}</td>;
                })}
                <td style={{...cell, textAlign: 'start'}}>{topics.length ? topics.map((p, i) => <div key={i}>{p.group_label && <b>{p.group_label}: </b>}{p.topic}</div>) : <span style={{color: '#9aa7b3'}}>—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {teachers.length === 0 && !error && <p>لا يوجد معلمون بعد. ادعُهم من قسم الإدارة.</p>}
      <p style={{fontSize: 13, color: '#4a6072'}}>يظهر عنوان الدرس عندما يطابق تاريخ الخطة تاريخ اليوم المختار ({dateKey.replace(/-/g, '/')} هـ).</p>
      <Link href="/dashboard" style={{display: 'block', marginTop: 12, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى اللوحة</Link>
    </main>
  );
}
