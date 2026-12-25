import React, {useEffect, useMemo, useState} from 'react';
import {Pressable, Text, View} from 'react-native';
import {supabase} from './supabase';
import {activeStages, normalizeBell, periodName, stageIndex, stagePeriods, toMin} from './bell';
import {BRAND, rtlText} from './theme';
import {Card, Muted} from './ui';
import type {Profile, Screen} from './types';

type Slot = {weekday: number; period: number; class_id: string; subject_id: string | null};
type Lesson = {period: number; classId: string; className: string; subject: string; start: string; end: string; recorded: boolean};

function riyadhClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Riyadh', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(now);
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  const map: Record<string, number | null> = {Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: null, Sat: null};
  return {day: `${get('year')}-${get('month')}-${get('day')}`, weekday: map[get('weekday')] ?? null, minutes: Number(get('hour')) * 60 + Number(get('minute'))};
}

/** الحصة الحالية للمعلم من الجدول المعتمد وجرس المدرسة، بتوقيت الرياض. */
export function CurrentPeriod({profile, go}: {profile: Profile; go: (s: Screen) => void}) {
  const [clock, setClock] = useState(() => riyadhClock());
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setClock(riyadhClock()), 15_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const {data: {user}} = await supabase.auth.getUser();
      if (!user) return;
      const now = riyadhClock();
      const [tt, bell, classes, subjects] = await Promise.all([
        supabase.from('timetable').select('weekday,period,class_id,subject_id').eq('teacher_id', user.id),
        supabase.from('school_bell').select('settings').maybeSingle(),
        supabase.from('classes').select('id,name,stage'),
        supabase.from('subjects').select('id,name'),
      ]);
      const rows = (tt.data ?? []) as Slot[];
      const classMap = new Map((classes.data ?? []).map(c => [c.id, c]));
      const subjectMap = new Map((subjects.data ?? []).map(s => [s.id, s.name]));
      const settings = !bell.error && bell.data ? normalizeBell(bell.data.settings) : null;
      const stages = settings ? activeStages(settings) : [];
      const today = (rows ?? []).filter(s => s.weekday === now.weekday);
      const classIds = [...new Set(today.map(s => s.class_id))];
      const students = classIds.length ? await supabase.from('students').select('id,class_id').in('class_id', classIds) : {data: []};
      const ids = (students.data ?? []).map(s => s.id);
      const marks = ids.length ? await supabase.from('period_attendance').select('student_id,period').eq('day', now.day).in('student_id', ids) : {data: []};
      const classOf = new Map((students.data ?? []).map(s => [s.id, s.class_id]));
      const recorded = new Set((marks.data ?? []).map(r => `${classOf.get(r.student_id)}-${r.period}`));
      const list = today.map(s => {
        const cls = classMap.get(s.class_id);
        const times = stages.length ? stagePeriods(stages[stageIndex(stages, cls?.stage)]).find(p => p.n === s.period) : undefined;
        return {period: s.period, classId: s.class_id, className: cls?.name ?? 'فصل', subject: s.subject_id ? subjectMap.get(s.subject_id) ?? '' : '', start: times?.start ?? '', end: times?.end ?? '', recorded: recorded.has(`${s.class_id}-${s.period}`)};
      }).sort((a, b) => a.period - b.period);
      if (alive) { setLessons(list); setLoaded(true); }
    })();
    return () => { alive = false; };
  }, [profile.school_id, clock.weekday]);

  const current = useMemo(() => lessons.find(l => l.start && clock.minutes >= toMin(l.start) && clock.minutes < toMin(l.end)) ?? null, [lessons, clock.minutes]);
  const next = useMemo(() => lessons.find(l => l.start && toMin(l.start) > clock.minutes) ?? null, [lessons, clock.minutes]);

  if (!loaded) return null;
  if (clock.weekday === null) return <Card><Text style={{fontWeight: '800', ...rtlText}}>اليوم إجازة</Text><Muted>لا توجد حصص يوم الجمعة أو السبت.</Muted></Card>;
  if (!lessons.length) return <Card><Text style={{fontWeight: '800', ...rtlText}}>لا حصة لك اليوم في الجدول المعتمد</Text></Card>;

  const open = (lesson: Lesson) => go({name: 'attendance', classId: lesson.classId, className: lesson.className, period: lesson.period});
  return (
    <Card>
      {current ? <>
        <Muted>الحصة الحالية</Muted>
        <Text style={{fontSize: 22, fontWeight: '800', color: BRAND, ...rtlText}}>{current.className}</Text>
        <Text style={rtlText}>الحصة {periodName(current.period)}{current.subject ? ` — ${current.subject}` : ''}</Text>
        {!!current.start && <Text style={{...rtlText, writingDirection: 'ltr'}}>{current.start} – {current.end}</Text>}
        <Text style={{fontWeight: '700', color: current.recorded ? '#1d6f6b' : '#a12222', ...rtlText}}>{current.recorded ? 'تم رصد حضور هذه الحصة' : 'لم يُرصد حضور هذه الحصة بعد'}</Text>
        <Pressable accessibilityRole="button" onPress={() => open(current)} style={{marginTop: 10, minHeight: 52, borderRadius: 14, backgroundColor: BRAND, alignItems: 'center', justifyContent: 'center'}}>
          <Text style={{color: 'white', fontWeight: '800', fontSize: 20}}>تحضير الآن</Text>
        </Pressable>
      </> : <Text style={{fontWeight: '800', ...rtlText}}>لا توجد حصة جارية الآن</Text>}
      {next && <View style={{marginTop: 12}}>
        <Muted>الحصة التالية</Muted>
        <Text style={{fontWeight: '800', ...rtlText}}>{next.className} — الحصة {periodName(next.period)}{next.subject ? ` — ${next.subject}` : ''}</Text>
        {!!next.start && <Text style={rtlText}>{next.start} – {next.end}</Text>}
      </View>}
      {!current && lessons.map(l => (
        <Pressable key={`${l.period}-${l.classId}`} onPress={() => open(l)} style={{marginTop: 8}}>
          <Text style={{color: BRAND, fontWeight: '700', ...rtlText}}>الحصة {periodName(l.period)} — {l.className} — تحضير</Text>
        </Pressable>
      ))}
    </Card>
  );
}
