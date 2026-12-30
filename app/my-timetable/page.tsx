'use client';
import {useEffect, useMemo, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';
import {WEEKDAYS, schoolWeekday} from '../../lib/schedule';
import {activeStages, periodName, periodTime, stageIndex, stagePeriods, useBell} from '../../lib/bell';
import {timetableSlotKey, type TeacherSlot} from '../../lib/teacher-timetable';
import {fetchTeacherTimetable, readCachedTimetable, subscribeTeacherTimetable} from '../../lib/timetable-live';
import {TeacherWeekPrint} from '../_components/TeacherWeekPrint';
import {usePrincipalName} from '../_components/PrincipalName';
import {TeacherWeekGrid, TIMETABLE_PRINT_CSS, TimetableSlotLabel} from '../_components/TeacherWeekGrid';
import {HomeLink} from '../_components/HomeLink';
import {appHome} from '../../lib/roles';

/**
 * «جدولي»: جدول المعلم الأسبوعي للعرض فقط.
 * يقرأ الجدول المعتمد في `timetable`، ولا يعرض مسودة الإدارة قبل الاعتماد.
 */
export default function MyTimetable() {
  const {ready, profile, theme: t} = useSchool();
  const {settings} = useBell();
  const stages = activeStages(settings);
  const [slots, setSlots] = useState<TeacherSlot[]>([]);
  const [classes, setClasses] = useState<Map<string, {id: string; name: string; stage?: string | null}>>(new Map());
  const [subjects, setSubjects] = useState<Map<string, string>>(new Map());
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [myName, setMyName] = useState('');
  const principal = usePrincipalName();
  const today = schoolWeekday(new Date());
  const [day, setDay] = useState(() => schoolWeekday(new Date()) ?? 0);

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    let stop = () => {};
    const apply = (data: {slots: TeacherSlot[]; classes: Map<string, {id: string; name: string; stage?: string | null}>; subjects: Map<string, string>; blocked: Set<string>}) => {
      setSlots(data.slots);
      setClasses(data.classes);
      setSubjects(data.subjects);
      setBlocked(data.blocked);
    };
    (async () => {
      const db = supabase();
      const {data: {user}} = await db.auth.getUser();
      if (!user || !alive) return;
      db.from('profiles').select('full_name').eq('user_id', user.id).maybeSingle().then(({data}) => { if (alive) setMyName(data?.full_name ?? ''); });
      const cached = readCachedTimetable(user.id);
      if (cached) { apply(cached); setLoaded(true); }
      const reload = async () => {
        try {
          const data = await fetchTeacherTimetable(db, user.id);
          if (!alive) return;
          apply(data);
          setError('');
        } catch {
          if (!alive) return;
          if (!cached) setError('تعذر تحميل الجدول. تحقق من الاتصال وحاول مرة أخرى.');
        } finally {
          if (alive) setLoaded(true);
        }
      };
      await reload();
      if (alive) stop = subscribeTeacherTimetable(db, user.id, reload);
    })();
    return () => { alive = false; stop(); };
  }, [ready]);

  const at = useMemo(() => new Map(slots.map(s => [timetableSlotKey(s.weekday, s.period), s])), [slots]);
  const myStages = useMemo(() => {
    const used = new Set(slots.map(s => stageIndex(stages, classes.get(s.class_id)?.stage)));
    return used.size ? stages.filter((_, i) => used.has(i)) : stages;
  }, [slots, classes, stages]);
  const periods = useMemo(() => {
    const count = Math.max(7, ...myStages.map(st => stagePeriods(st).length), ...slots.map(s => s.period));
    return Array.from({length: count}, (_, i) => i + 1);
  }, [myStages, slots]);

  const labelOf = (slot?: TeacherSlot) => slot ? {
    className: classes.get(slot.class_id)?.name ?? 'فصل',
    subjectName: slot.subject_id ? subjects.get(slot.subject_id) ?? '' : '',
  } : null;

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const title = 'جدولي';
  return (
    <main style={{maxWidth: 900, margin: 'auto', padding: '16px 14px 40px'}}>
      <style>{TIMETABLE_PRINT_CSS}</style>
      <style>{`@media (max-width: 700px) { .teacher-week-wrap { display: none } } @media (min-width: 701px) { .teacher-day-list { display: none } }`}</style>
      <HomeLink role={profile?.role} theme={t} className="no-print"/>
      <div className="no-print" style={{background: t.primary, color: 'white', borderRadius: 22, padding: '18px 20px'}}>
        <h1 style={{margin: 0, fontSize: 26}}>{title}</h1>
        <p style={{margin: '6px 0 0', fontSize: 15}}>
          {loaded ? `${slots.length} حصة في الأسبوع` : 'جارٍ تحميل حصصك...'}
          {today === null ? ' · اليوم إجازة' : ''}
        </p>
        <p style={{margin: '6px 0 0', fontSize: 14, opacity: .95}}>يعرض الجدول الذي اعتمدته الإدارة فقط. لا يمكن تعديله من هنا.</p>
      </div>

      {error && <p role="alert" className="no-print" style={{color: '#a12222'}}>{error}</p>}
      {loaded && !error && slots.length === 0 && (
        <div className="no-print" style={{marginTop: 16, background: 'white', borderRadius: 16, padding: 18, textAlign: 'center', color: '#4a6072'}}>
          لم يُعتمد جدولك بعد. سيظهر هنا عندما تعتمد الإدارة جدول المدرسة.
        </div>
      )}

      {loaded && slots.length > 0 && <>
        <div className="no-print" style={{display: 'flex', justifyContent: 'flex-end', marginTop: 14}}>
          <button type="button" onClick={() => window.print()} style={{minHeight: 44, padding: '0 18px', borderRadius: 12, border: `1px solid ${t.primary}`, background: 'white', color: t.primary, fontFamily: 'inherit', fontWeight: 700, cursor: 'pointer'}}>طباعة</button>
        </div>

        <div className="teacher-day-list no-print">
          <div role="tablist" aria-label="أيام الأسبوع" style={{display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 6, marginTop: 12}}>
            {WEEKDAYS.map((name, d) => {
              const selected = d === day;
              return (
                <button key={name} type="button" role="tab" aria-selected={selected} onClick={() => setDay(d)}
                  style={{minHeight: 52, borderRadius: 14, border: `2px solid ${d === today ? t.primary : '#d5e0e8'}`, background: selected ? t.primary : 'white', color: selected ? 'white' : t.primary, fontFamily: 'inherit', fontWeight: 700, fontSize: 14, cursor: 'pointer'}}>
                  {name}
                </button>
              );
            })}
          </div>
          <ol style={{listStyle: 'none', padding: 0, margin: '12px 0 0', display: 'grid', gap: 8}}>
            {periods.map(period => {
              const slot = at.get(timetableSlotKey(day, period));
              const label = labelOf(slot);
              const isBlocked = blocked.has(timetableSlotKey(day, period));
              return (
                <li key={period} style={{display: 'flex', gap: 12, alignItems: 'center', padding: '12px 14px', borderRadius: 16, background: label ? 'white' : '#f4f6f8', border: '1.5px solid #e3eaf0'}}>
                  <div style={{width: 78, textAlign: 'center', flex: 'none'}}>
                    <div style={{fontWeight: 800}}>{periodName(period)}</div>
                    <div style={{fontSize: 12, direction: 'ltr', color: '#4a6072'}}>{periodTime(myStages, period)}</div>
                  </div>
                  <div style={{flex: 1, textAlign: 'center'}}>
                    <TimetableSlotLabel label={label} blocked={isBlocked}/>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="teacher-week-wrap no-print" style={{marginTop: 16}}>
          <TeacherWeekGrid
            slots={slots}
            classes={classes}
            subjects={subjects}
            blocked={blocked}
            periods={periods}
            periodTimes={period => periodTime(myStages, period)}
            today={today}
            theme={t}
          />
        </div>
        <TeacherWeekPrint className="print-only" periods={periods} school={profile?.schools?.name} girls={profile?.schools?.school_type === 'girls'}
          principal={profile?.schools?.solo ? undefined : principal}
          sheets={[{
            id: 'me', name: myName, load: slots.length, time: n => periodTime(myStages, n),
            cells: Object.fromEntries([
              ...[...blocked].map(k => [k, {title: 'محجوز', kind: 'blocked' as const}]),
              ...slots.map(s => [timetableSlotKey(s.weekday, s.period), {title: classes.get(s.class_id)?.name ?? 'فصل', note: subjects.get(s.subject_id ?? '')}]),
            ]),
          }]}/>
      </>}

      <p className="no-print" style={{fontSize: 13, color: '#4a6072', marginTop: 14}}>أوقات الحصص من «الجرس المدرسي».</p>
      <Link href={appHome(profile?.role, profile?.schools?.solo)} className="no-print" style={{display: 'block', marginTop: 12, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى لوحة التحكم</Link>
    </main>
  );
}
