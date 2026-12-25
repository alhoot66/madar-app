import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, Text, View} from 'react-native';
import {supabase} from './supabase';
import {savePeriods} from './attendance';
import {activeStages, DEFAULT_PERIODS, normalizeBell, periodName, stageIndex, stagePeriods, toMin, type Period} from './bell';
import {formatDay, STATUS_LABEL, shiftDay, todayLocal} from './dates';
import {Back, Button, Card, ErrorText, Heading, Muted, OkText} from './ui';
import {BRAND, DANGER, OK, rtlRow, rtlText} from './theme';
import type {PeriodRow, Profile, Status, Student} from './types';

const ORDER: Status[] = ['present', 'absent', 'late', 'excused'];
const COLOR: Record<Status, string> = {present: OK, absent: DANGER, late: '#b26a00', excused: '#4a6072'};

export function Attendance({profile, classId, className, initialPeriod, onBack}: {profile: Profile; classId: string; className: string; initialPeriod?: number; onBack: () => void}) {
  const [students, setStudents] = useState<Student[]>([]);
  const [periods, setPeriods] = useState<Period[]>(DEFAULT_PERIODS);
  const [timed, setTimed] = useState(false);
  const [day, setDay] = useState(todayLocal());
  const [period, setPeriod] = useState(initialPeriod && initialPeriod > 0 ? initialPeriod : 1);
  const [marks, setMarks] = useState<Record<string, Record<number, Status>>>({});
  const [savedCols, setSavedCols] = useState<Set<number>>(new Set());
  const [dirty, setDirty] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const {teacherOwnsClass} = await import('./classesApi');
      if (!await teacherOwnsClass(profile, classId)) { setError('هذا الفصل ليس من فصولك'); setLoading(false); return; }
      const [c, s, b] = await Promise.all([
        supabase.from('classes').select('name,stage').eq('id', classId).single(),
        supabase.from('students').select('id,full_name').eq('class_id', classId).order('full_name'),
        supabase.from('school_bell').select('settings').maybeSingle(),
      ]);
      if (c.error || s.error) { setError('تعذر تحميل الفصل'); setLoading(false); return; }
      setStudents(s.data ?? []);
      const bell = !b.error && b.data ? normalizeBell(b.data.settings) : null;
      if (bell) {
        const stages = activeStages(bell);
        const ps = stagePeriods(stages[stageIndex(stages, (c.data as {stage?: string} | null)?.stage)]);
        if (ps.length) { setPeriods(ps); setTimed(true); }
      }
      setLoading(false);
    })();
  }, [classId]);

  const load = useCallback(async () => {
    if (!students.length) return;
    setMsg(''); setError(''); setDirty(new Set());
    const m: Record<string, Record<number, Status>> = {};
    for (const s of students) m[s.id] = {};
    const {data, error: e} = await supabase.from('period_attendance').select('student_id,period,status').eq('day', day).in('student_id', students.map(s => s.id));
    if (e) {
      setError(/period_attendance/.test(e.message) ? 'غياب الحصص غير مفعّل بعد في قاعدة البيانات.' : 'تعذر تحميل غياب هذا اليوم');
      setMarks(m); setSavedCols(new Set()); return;
    }
    const cols = new Set<number>();
    for (const r of data ?? []) { (m[r.student_id] ??= {})[r.period] = r.status as Status; cols.add(r.period); }
    setMarks(m); setSavedCols(cols);
  }, [students, day]);
  useEffect(() => { load(); }, [load]);

  const minutes = new Date().getHours() * 60 + new Date().getMinutes();
  const isToday = day === todayLocal();
  const locked = (p: Period) => timed && isToday && toMin(p.start) > minutes;
  const current = periods.find(p => p.n === period) ?? periods[0];
  const statusOf = (sid: string, n: number): Status => marks[sid]?.[n] ?? 'present';

  function cycle(sid: string) {
    if (!current || locked(current)) return;
    const next = ORDER[(ORDER.indexOf(statusOf(sid, current.n)) + 1) % ORDER.length];
    setMarks(m => ({...m, [sid]: {...m[sid], [current.n]: next}}));
    setDirty(d => new Set(d).add(current.n));
  }
  function allPresent() {
    if (!current || locked(current)) return;
    setMarks(m => { const x = {...m}; for (const s of students) x[s.id] = {...x[s.id], [current.n]: 'present'}; return x; });
    setDirty(d => new Set(d).add(current.n));
  }
  function absentAllDay(sid: string) {
    const open = periods.filter(p => !locked(p)).map(p => p.n);
    setMarks(m => ({...m, [sid]: {...m[sid], ...Object.fromEntries(open.map(n => [n, 'absent' as Status]))}}));
    setDirty(d => { const x = new Set(d); open.forEach(n => x.add(n)); return x; });
  }

  const absentToday = useMemo(() => students.filter(s => periods.some(p => (savedCols.has(p.n) || dirty.has(p.n)) && statusOf(s.id, p.n) !== 'present')),
    // statusOf يعتمد على marks
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [students, periods, savedCols, dirty, marks]);

  async function save() {
    if (dirty.size === 0) return;
    const {data: {user}} = await supabase.auth.getUser();
    if (!user) { setError('انتهت جلسة الدخول. سجّل الدخول ثم أعد الحفظ.'); return; }
    setBusy(true); setError(''); setMsg('');
    const cols = [...dirty].sort((a, b) => a - b);
    const rows: PeriodRow[] = students.flatMap(s => cols.map(n => ({
      school_id: profile.school_id, student_id: s.id, day, period: n, status: statusOf(s.id, n), recorded_by: user.id,
    })));
    const {error: e} = await savePeriods(supabase, rows);
    setBusy(false);
    if (e) {
      setError(/period_attendance/.test(e.message) ? 'غياب الحصص غير مفعّل بعد في قاعدة البيانات.' : 'تعذر حفظ الغياب. حاول مرة أخرى.');
      return;
    }
    await load();
    setMsg(`تم حفظ غياب ${cols.map(n => `الحصة ${periodName(n)}`).join('، ')}`);
  }

  if (loading) return <><Back onPress={onBack}/><ActivityIndicator/></>;
  return (
    <>
      <Back onPress={onBack}/>
      <Heading>تسجيل الغياب</Heading>
      <Muted>{className} — {formatDay(day)}</Muted>
      <View style={{flexDirection: rtlRow, gap: 8}}>
        <Pressable onPress={() => setDay(d => shiftDay(d, -1))} style={chip}><Text style={chipText}>اليوم السابق</Text></Pressable>
        <Pressable onPress={() => setDay(todayLocal())} style={chip}><Text style={chipText}>اليوم</Text></Pressable>
        <Pressable disabled={day >= todayLocal()} onPress={() => setDay(d => d < todayLocal() ? shiftDay(d, 1) : d)} style={[chip, day >= todayLocal() && {opacity: 0.4}]}>
          <Text style={chipText}>اليوم التالي</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{flexDirection: rtlRow, gap: 8}}>
        {periods.map(p => (
          <Pressable key={p.n} onPress={() => setPeriod(p.n)} style={[chip, period === p.n && {backgroundColor: BRAND, borderColor: BRAND}]}>
            <Text style={[chipText, period === p.n && {color: 'white'}]}>
              {periodName(p.n)}{timed ? ` ${p.start}` : ''}{locked(p) ? ' 🔒' : savedCols.has(p.n) && !dirty.has(p.n) ? ' ✓' : ''}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {current && locked(current)
        ? <Muted>لم يحن وقت هذه الحصة بعد.</Muted>
        : <Button label={savedCols.has(period) && !dirty.has(period) ? 'هذه الحصة مرصودة — إعادة رصد الكل حاضر' : 'الكل حاضر في هذه الحصة'} onPress={allPresent}/>}
      {students.length === 0 && <Muted>لا يوجد طلاب في هذا الفصل.</Muted>}
      {students.map(s => {
        const st = statusOf(s.id, period);
        const recorded = savedCols.has(period) || dirty.has(period);
        return (
          <Card key={s.id} style={{paddingVertical: 12}}>
            <Text style={{fontWeight: '700', ...rtlText}}>{s.full_name}</Text>
            <View style={{flexDirection: rtlRow, gap: 8, flexWrap: 'wrap'}}>
              <Pressable disabled={!current || locked(current)} onPress={() => cycle(s.id)}
                style={{minHeight: 40, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1.5, borderColor: COLOR[st], backgroundColor: recorded && st !== 'present' ? COLOR[st] : 'white', justifyContent: 'center'}}>
                <Text style={{color: recorded && st !== 'present' ? 'white' : COLOR[st], fontWeight: '700'}}>{STATUS_LABEL[st]}</Text>
              </Pressable>
              <Pressable onPress={() => absentAllDay(s.id)} style={{minHeight: 40, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: DANGER, justifyContent: 'center'}}>
                <Text style={{color: DANGER, fontWeight: '700'}}>غائب طوال اليوم</Text>
              </Pressable>
            </View>
          </Card>
        );
      })}
      <Button label={dirty.size ? `حفظ: ${[...dirty].sort((a, b) => a - b).map(n => `الحصة ${periodName(n)}`).join('، ')}` : 'اضغط على حالة طالب لرصد الحصة'} onPress={save} busy={busy} disabled={dirty.size === 0}/>
      <OkText>{msg}</OkText>
      <ErrorText>{error}</ErrorText>
      {absentToday.length > 0 && (
        <Card>
          <Heading>غير الحاضرين</Heading>
          {absentToday.map(s => <Muted key={s.id}>{s.full_name}</Muted>)}
        </Card>
      )}
    </>
  );
}

const chip = {minHeight: 40, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: '#d5dee7', backgroundColor: 'white', justifyContent: 'center'} as const;
const chipText = {fontWeight: '700' as const, color: '#24384a'};
