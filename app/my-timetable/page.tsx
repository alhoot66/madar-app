'use client';
import {useEffect, useMemo, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';
import {WEEKDAYS, schoolWeekday} from '../../lib/schedule';
import {activeStages, periodName, stageIndex, stagePeriods, toMin, useBell, type Period} from '../../lib/bell';

type Cls = {id: string; name: string; stage?: string | null};
type Slot = {weekday: number; period: number; class_id: string; subject_id: string | null};

/**
 * «جدولي»: جدول المعلم الأسبوعي للعرض فقط، من جدول المدرسة الذي تعتمده الإدارة.
 * مصمم للجوال: اليوم الحالي يظهر أولًا، والحصة الجارية مُعلَّمة بأوقات «الجرس المدرسي».
 */
export default function MyTimetable() {
  const {ready, theme: t} = useSchool();
  const {settings} = useBell();
  const stages = activeStages(settings);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [classes, setClasses] = useState<Map<string, Cls>>(new Map());
  const [subjects, setSubjects] = useState<Map<string, string>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => new Date());
  const today = schoolWeekday(now); // null يوم الجمعة والسبت
  const [day, setDay] = useState<number>(() => schoolWeekday(new Date()) ?? 0);

  // نحدّث الوقت كل نصف دقيقة لتتحرك علامة «الآن» مع الجرس.
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(id); }, []);

  useEffect(() => {
    if (!ready) return;
    (async () => {
      const db = supabase();
      const {data: {user}} = await db.auth.getUser();
      if (!user) return;
      const [s, c, sub] = await Promise.all([
        db.from('timetable').select('weekday,period,class_id,subject_id').eq('teacher_id', user.id),
        db.from('classes').select('id,name,stage'),
        db.from('subjects').select('id,name'),
      ]);
      if (s.error) {
        // subject_id يأتي مع migration 024؛ قبلها نقرأ الفصل فقط.
        const old = await db.from('timetable').select('weekday,period,class_id').eq('teacher_id', user.id);
        if (old.error) { setError('تعذر تحميل الجدول. تحقق من الاتصال وحاول مرة أخرى.'); return; }
        setSlots((old.data ?? []).map(r => ({...r, subject_id: null})));
      } else setSlots((s.data ?? []) as Slot[]);
      setClasses(new Map((c.data ?? []).map(x => [x.id, x as Cls])));
      setSubjects(new Map((sub.data ?? []).map(x => [x.id, x.name])));
      setLoaded(true);
    })();
  }, [ready]);

  // أوقات الحصة حسب مرحلة الفصل (الفسحة في الابتدائي غير المتوسط).
  const periodsFor = (classId?: string): Period[] => stagePeriods(stages[stageIndex(stages, classes.get(classId ?? '')?.stage)]);
  const at = useMemo(() => {
    const m = new Map<string, Slot>();
    for (const s of slots) m.set(`${s.weekday}-${s.period}`, s);
    return m;
  }, [slots]);
  const maxPeriod = Math.max(7, ...stages.map(st => stagePeriods(st).length), ...slots.map(s => s.period));
  const periods = Array.from({length: maxPeriod}, (_, i) => i + 1);
  const minutes = now.getHours() * 60 + now.getMinutes();

  function timeOf(d: number, p: number): Period | undefined {
    const s = at.get(`${d}-${p}`);
    // الحصة الفارغة تأخذ وقت أول مرحلة يدرّسها المعلم، وإلا المرحلة الأولى
    return periodsFor(s?.class_id ?? slots[0]?.class_id).find(x => x.n === p);
  }
  const isNow = (d: number, p: number) => {
    if (d !== today) return false;
    const tm = timeOf(d, p);
    return !!tm && minutes >= toMin(tm.start) && minutes < toMin(tm.end);
  };
  const isPast = (d: number, p: number) => {
    if (d !== today) return false;
    const tm = timeOf(d, p);
    return !!tm && minutes >= toMin(tm.end);
  };
  // الحصة القادمة اليوم (للتنبيه أعلى الصفحة)
  const next = today === null ? null : periods
    .map(p => ({p, s: at.get(`${today}-${p}`), tm: timeOf(today, p)}))
    .find(x => x.s && x.tm && toMin(x.tm.end) > minutes) ?? null;
  const nextIsNow = next && next.tm && minutes >= toMin(next.tm.start);

  const label = (s?: Slot) => s ? {cls: classes.get(s.class_id)?.name ?? 'فصل', sub: s.subject_id ? subjects.get(s.subject_id) ?? '' : ''} : null;
  const dayCount = (d: number) => slots.filter(s => s.weekday === d).length;

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  return (
    <main style={{maxWidth: 820, margin: 'auto', padding: '16px 14px 40px'}}>
      <div style={{background: t.primary, color: 'white', borderRadius: 22, padding: '18px 20px'}}>
        <h1 style={{margin: 0, fontSize: 26}}>🗓️ جدولي</h1>
        <p style={{margin: '6px 0 0', fontSize: 15, opacity: .95}}>
          {loaded ? `${slots.length} حصة في الأسبوع` : 'جارٍ تحميل حصصك...'}
          {today === null && ' · اليوم إجازة'}
        </p>
        {next && (
          <div style={{marginTop: 12, background: 'rgba(255,255,255,.16)', borderRadius: 14, padding: '10px 14px', fontSize: 16}}>
            {nextIsNow ? 'الآن: ' : 'حصتك القادمة: '}
            <b>الحصة {periodName(next.p)}</b> — {label(next.s)?.cls}{label(next.s)?.sub ? ` · ${label(next.s)?.sub}` : ''}
            {next.tm && <span style={{direction: 'ltr', display: 'inline-block', marginInlineStart: 8, opacity: .9}}>{next.tm.start} – {next.tm.end}</span>}
          </div>
        )}
      </div>

      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      {loaded && !slots.length && (
        <div style={{marginTop: 16, background: 'white', borderRadius: 16, padding: 18, textAlign: 'center', color: '#4a6072'}}>
          لم يُعتمد جدولك بعد. سيظهر هنا تلقائيًا عندما تعتمد الإدارة جدول المدرسة.
        </div>
      )}

      {loaded && slots.length > 0 && <>
        {/* أزرار الأيام: اليوم الحالي مميز */}
        <div role="tablist" aria-label="أيام الأسبوع" style={{display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 6, marginTop: 16}}>
          {WEEKDAYS.map((name, d) => {
            const sel = d === day;
            return (
              <button key={name} role="tab" aria-selected={sel} onClick={() => setDay(d)}
                style={{minHeight: 56, borderRadius: 14, border: `2px solid ${d === today ? t.primary : '#d5e0e8'}`, background: sel ? t.primary : 'white', color: sel ? 'white' : t.primary, fontFamily: 'inherit', fontWeight: 700, fontSize: 15, cursor: 'pointer', padding: '4px 2px', lineHeight: 1.3}}>
                {name}
                <small style={{display: 'block', fontWeight: 400, fontSize: 12, opacity: .85}}>{d === today ? 'اليوم' : `${dayCount(d)} حصص`}</small>
              </button>
            );
          })}
        </div>

        {/* حصص اليوم المختار */}
        <ol style={{listStyle: 'none', padding: 0, margin: '14px 0 0', display: 'grid', gap: 8}}>
          {periods.map(p => {
            const s = at.get(`${day}-${p}`);
            const l = label(s);
            const tm = timeOf(day, p);
            const live = isNow(day, p);
            const past = isPast(day, p);
            return (
              <li key={p} aria-current={live ? 'time' : undefined}
                style={{display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 16,
                  background: live ? t.primary : l ? 'white' : '#f4f6f8', color: live ? 'white' : undefined,
                  border: live ? `2px solid ${t.primaryDark}` : '1.5px solid #e3eaf0', opacity: past && !live ? .55 : 1,
                  boxShadow: live ? '0 6px 18px rgba(0,0,0,.15)' : undefined}}>
                <div style={{flex: 'none', width: 74, textAlign: 'center'}}>
                  <div style={{fontWeight: 800, fontSize: 15}}>{periodName(p)}</div>
                  {tm && <div style={{fontSize: 12, direction: 'ltr', opacity: .8}}>{tm.start} – {tm.end}</div>}
                </div>
                <div style={{flex: 1, minWidth: 0}}>
                  {l ? <>
                    <div style={{fontWeight: 800, fontSize: 18, color: live ? 'white' : t.primary}}>{l.cls}</div>
                    {l.sub && <div style={{fontSize: 15, opacity: .9}}>{l.sub}</div>}
                  </> : <div style={{color: live ? 'white' : '#7b8d9c'}}>فراغ</div>}
                </div>
                {live && <span style={{flex: 'none', background: 'white', color: t.primary, borderRadius: 999, padding: '4px 12px', fontWeight: 800, fontSize: 14}}>الآن</span>}
              </li>
            );
          })}
        </ol>

        {/* الأسبوع كاملًا في جدول واحد (يتحرك أفقيًا على الجوال) */}
        <h2 style={{fontSize: 18, margin: '26px 0 8px', color: t.primary}}>الأسبوع كاملًا</h2>
        <div style={{overflowX: 'auto', background: 'white', borderRadius: 16, padding: 6}}>
          <table style={{borderCollapse: 'separate', borderSpacing: 3, width: '100%', minWidth: 560, fontSize: 13}}>
            <thead>
              <tr>
                <th style={{padding: 6, background: t.soft, borderRadius: 8}}>الحصة</th>
                {WEEKDAYS.map((name, d) => <th key={name} style={{padding: 6, borderRadius: 8, background: d === today ? t.primary : t.soft, color: d === today ? 'white' : undefined}}>{name}</th>)}
              </tr>
            </thead>
            <tbody>
              {periods.map(p => (
                <tr key={p}>
                  <th scope="row" style={{padding: 6, background: t.soft, borderRadius: 8, whiteSpace: 'nowrap'}}>{periodName(p)}</th>
                  {WEEKDAYS.map((name, d) => {
                    const l = label(at.get(`${d}-${p}`));
                    const live = isNow(d, p);
                    return (
                      <td key={name} style={{padding: '6px 4px', textAlign: 'center', borderRadius: 8, verticalAlign: 'middle',
                        background: live ? t.primary : l ? (d === today ? t.soft : '#f7fafc') : 'transparent', color: live ? 'white' : undefined,
                        outline: d === today ? `1px solid ${t.accent}` : undefined}}>
                        {l ? <><b>{l.cls}</b>{l.sub && <div style={{fontSize: 12, opacity: .85}}>{l.sub}</div>}</> : <span style={{color: '#b5c2cc'}}>—</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>}

      <p style={{fontSize: 13, color: '#4a6072', marginTop: 14}}>الجدول تعتمده الإدارة، وأوقات الحصص من «الجرس المدرسي».</p>
      <Link href="/teacher" style={{display: 'block', marginTop: 12, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى الرئيسية</Link>
    </main>
  );
}
