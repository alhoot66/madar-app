'use client';
import {useEffect, useMemo, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';
import {riyadhClock} from '../../lib/riyadh';
import {activeStages, normalizeBell, periodName, stageIndex, stagePeriods, toMin, DEFAULT_BELL, type BellSettings} from '../../lib/bell';
import {fetchTeacherTimetable, subscribeTeacherTimetable} from '../../lib/timetable-live';
import type {TeacherSlot} from '../../lib/teacher-timetable';
import type {Theme} from '../../lib/theme';

type Lesson = {period: number; classId: string; className: string; subject: string; start: string; end: string; recorded: boolean};

/** بطاقة الحصة الحالية للمعلم: من الجدول المعتمد وأوقات جرس المدرسة، بتوقيت الرياض. */
export function CurrentPeriodCard({theme: t}: {theme: Theme}) {
  const {ready, profile} = useSchool();
  const [clock, setClock] = useState(() => riyadhClock());
  const [slots, setSlots] = useState<TeacherSlot[]>([]);
  const [classes, setClasses] = useState<Map<string, {name: string; stage?: string | null}>>(new Map());
  const [subjects, setSubjects] = useState<Map<string, string>>(new Map());
  const [bell, setBell] = useState<BellSettings>(DEFAULT_BELL);
  const [recorded, setRecorded] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setClock(riyadhClock()), 15_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!ready || !profile) return;
    let alive = true;
    let stop = () => {};
    (async () => {
      const db = supabase();
      const {data: {user}} = await db.auth.getUser();
      if (!user || !alive) return;
      const reload = async () => {
        try {
          const [tt, bellRow] = await Promise.all([
            fetchTeacherTimetable(db, user.id),
            db.from('school_bell').select('settings').maybeSingle(),
          ]);
          if (!alive) return;
          setSlots(tt.slots);
          setClasses(tt.classes);
          setSubjects(tt.subjects);
          if (!bellRow.error && bellRow.data) setBell(normalizeBell(bellRow.data.settings));
          const day = riyadhClock().day;
          const classIds = [...new Set(tt.slots.map(s => s.class_id))];
          if (classIds.length) {
            const students = await db.from('students').select('id,class_id').in('class_id', classIds);
            const ids = (students.data ?? []).map(s => s.id);
            if (ids.length) {
              const marks = await db.from('period_attendance').select('student_id,period').eq('day', day).in('student_id', ids);
              const classOf = new Map((students.data ?? []).map(s => [s.id, s.class_id]));
              setRecorded(new Set((marks.data ?? []).map(r => `${classOf.get(r.student_id)}-${r.period}`)));
            }
          }
        } finally {
          if (alive) setLoaded(true);
        }
      };
      await reload();
      if (alive) stop = subscribeTeacherTimetable(db, user.id, reload);
    })();
    return () => { alive = false; stop(); };
  }, [ready, profile]);

  const lessons = useMemo(() => {
    if (clock.weekday === null) return [] as Lesson[];
    const stages = activeStages(bell);
    return slots.filter(s => s.weekday === clock.weekday).map(s => {
      const cls = classes.get(s.class_id);
      const times = stagePeriods(stages[stageIndex(stages, cls?.stage)]).find(p => p.n === s.period);
      return {
        period: s.period,
        classId: s.class_id,
        className: cls?.name ?? 'فصل',
        subject: s.subject_id ? subjects.get(s.subject_id) ?? '' : '',
        start: times?.start ?? '',
        end: times?.end ?? '',
        recorded: recorded.has(`${s.class_id}-${s.period}`),
      };
    }).sort((a, b) => a.period - b.period);
  }, [slots, classes, subjects, bell, clock.weekday, recorded]);

  const current = lessons.find(l => l.start && clock.minutes >= toMin(l.start) && clock.minutes < toMin(l.end)) ?? null;
  const next = lessons.find(l => l.start && toMin(l.start) > clock.minutes) ?? null;

  if (!ready || !loaded) return null;
  const box: React.CSSProperties = {marginTop: 16, background: 'white', borderRadius: 18, padding: 16, border: `1.5px solid ${t.accent}`};

  if (clock.weekday === null) {
    return <section style={box}><b>اليوم إجازة</b><p style={{margin: '6px 0 0', color: '#4a6072'}}>لا توجد حصص يوم الجمعة أو السبت. يظهر جدولك في أيام الدراسة.</p></section>;
  }
  if (!lessons.length) {
    return <section style={box}><b>لا حصة لك اليوم في الجدول المعتمد</b><p style={{margin: '6px 0 0', color: '#4a6072'}}>إذا اعتمدت الإدارة الجدول سيظهر هنا مباشرة.</p></section>;
  }

  const line = (lesson: Lesson, title: string) => (
    <div>
      <div style={{fontSize: 13, color: '#4a6072'}}>{title}</div>
      <div style={{fontSize: 22, fontWeight: 800, color: t.primary}}>{lesson.className}</div>
      <div>الحصة {periodName(lesson.period)}{lesson.subject ? ` — ${lesson.subject}` : ''}</div>
      {lesson.start && <div style={{direction: 'ltr', textAlign: 'right'}}>{lesson.start} – {lesson.end}</div>}
      <div style={{marginTop: 4, fontWeight: 700, color: lesson.recorded ? '#1d6f6b' : '#a12222'}}>{lesson.recorded ? 'تم رصد حضور هذه الحصة' : 'لم يُرصد حضور هذه الحصة بعد'}</div>
    </div>
  );

  return (
    <section style={box}>
      {current ? line(current, 'الحصة الحالية') : <div><b>لا توجد حصة جارية الآن</b><p style={{margin: '6px 0 0', color: '#4a6072'}}>هذه فسحة أو وقت قبل الدوام أو بعده. جدول اليوم:</p></div>}
      {current && (
        <Link href={`/classes/attendance?id=${encodeURIComponent(current.classId)}&period=${current.period}`}
          style={{display: 'block', marginTop: 12, minHeight: 52, borderRadius: 14, background: t.primary, color: 'white', textAlign: 'center', lineHeight: '52px', textDecoration: 'none', fontWeight: 800, fontSize: 20}}>
          تحضير الآن
        </Link>
      )}
      {next && <div style={{marginTop: 14}}>{line(next, current ? 'الحصة التالية' : 'الحصة القادمة')}</div>}
      {!current && (
        <ol style={{margin: '12px 0 0', paddingInlineStart: 18}}>
          {lessons.map(l => (
            <li key={`${l.period}-${l.classId}`} style={{marginBottom: 6}}>
              الحصة {periodName(l.period)} — {l.className}{l.subject ? ` — ${l.subject}` : ''} {l.start ? `(${l.start} – ${l.end})` : ''}
              {' '}<Link href={`/classes/attendance?id=${encodeURIComponent(l.classId)}&period=${l.period}`} style={{color: t.primary, fontWeight: 700}}>تحضير</Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
