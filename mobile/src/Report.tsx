import React, {useEffect, useState} from 'react';
import {ActivityIndicator, Pressable, Share, Text, View} from 'react-native';
import {supabase} from './supabase';
import {formatMonth, monthEnd, monthLocal, shiftMonth, STATUS_LABEL} from './dates';
import {Back, Button, Card, ErrorText, Heading, Muted} from './ui';
import {rtlRow, rtlText} from './theme';
import type {Profile} from './types';

type Line = {name: string; absent: number; late: number; excused: number};
type Note = {name: string; day: string; status: string; reason: string};

export function Report({profile, classId, className, onBack}: {profile: Profile; classId: string; className: string; onBack: () => void}) {
  const [month, setMonth] = useState(monthLocal());
  const [lines, setLines] = useState<Line[] | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      setError(''); setLines(null);
      const {teacherOwnsClass} = await import('./classesApi');
      if (!await teacherOwnsClass(profile, classId)) { setError('هذا الفصل ليس من فصولك'); setLines([]); return; }
      const [c, s] = await Promise.all([
        supabase.from('classes').select('name').eq('id', classId).single(),
        supabase.from('students').select('id,full_name').eq('class_id', classId).order('full_name'),
      ]);
      if (c.error || s.error) { setError('تعذر تحميل الفصل'); setLines([]); return; }
      const students = s.data ?? [];
      if (!students.length) { setLines([]); setNotes([]); return; }
      const {data, error: e} = await supabase.from('attendance').select('student_id,status,day,reason').gte('day', `${month}-01`).lte('day', monthEnd(month)).in('student_id', students.map(x => x.id));
      if (e) { setError('تعذر تحميل الغياب'); setLines([]); return; }
      const by: Record<string, Line> = {};
      for (const st of students) by[st.id] = {name: st.full_name, absent: 0, late: 0, excused: 0};
      for (const r of data ?? []) {
        if (r.status === 'absent') by[r.student_id].absent++;
        else if (r.status === 'late') by[r.student_id].late++;
        else if (r.status === 'excused') by[r.student_id].excused++;
      }
      setLines(students.map(st => by[st.id]));
      const nm = new Map(students.map(st => [st.id, st.full_name]));
      setNotes((data ?? []).filter(r => r.reason).sort((a, b) => a.day.localeCompare(b.day)).map(r => ({name: nm.get(r.student_id) ?? '', day: r.day, status: r.status, reason: r.reason as string})));
    })();
  }, [classId, month]);

  async function share() {
    if (!lines?.length) return;
    const body = [
      `تقرير الغياب — ${profile.schools?.name ?? ''} — ${className} — ${formatMonth(month)}`,
      'الطالب\tغياب\tتأخر\tبعذر',
      ...lines.map(l => `${l.name}\t${l.absent}\t${l.late}\t${l.excused}`),
    ].join('\n');
    await Share.share({message: body}).catch(() => {});
  }

  const tot = (lines ?? []).reduce((a, l) => ({absent: a.absent + l.absent, late: a.late + l.late, excused: a.excused + l.excused}), {absent: 0, late: 0, excused: 0});
  return (
    <>
      <Back onPress={onBack}/>
      <Heading>تقرير الغياب الشهري</Heading>
      <Muted>{profile.schools?.name} — فصل {className}</Muted>
      <View style={{flexDirection: rtlRow, gap: 8}}>
        <Pressable onPress={() => setMonth(m => shiftMonth(m, -1))} style={chip}><Text style={chipText}>الشهر السابق</Text></Pressable>
        <View style={[chip, {flex: 1, alignItems: 'center'}]}><Text style={chipText}>{formatMonth(month)}</Text></View>
        <Pressable disabled={month >= monthLocal()} onPress={() => setMonth(m => m < monthLocal() ? shiftMonth(m, 1) : m)} style={[chip, month >= monthLocal() && {opacity: 0.4}]}>
          <Text style={chipText}>الشهر التالي</Text>
        </Pressable>
      </View>
      <ErrorText>{error}</ErrorText>
      {lines === null ? <ActivityIndicator/> : lines.length === 0 ? <Muted>لا يوجد طلاب في هذا الفصل.</Muted> : (
        <Card>
          <View style={{flexDirection: rtlRow, justifyContent: 'space-between'}}>
            <Text style={{flex: 2, fontWeight: '700', ...rtlText}}>الطالب</Text>
            <Text style={col}>غياب</Text><Text style={col}>تأخر</Text><Text style={col}>بعذر</Text>
          </View>
          {lines.map(l => (
            <View key={l.name} style={{flexDirection: rtlRow, justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderTopColor: '#eef2f6'}}>
              <Text style={{flex: 2, ...rtlText}}>{l.name}</Text>
              <Text style={col}>{l.absent}</Text><Text style={col}>{l.late}</Text><Text style={col}>{l.excused}</Text>
            </View>
          ))}
          <View style={{flexDirection: rtlRow, justifyContent: 'space-between', paddingTop: 8}}>
            <Text style={{flex: 2, fontWeight: '700', ...rtlText}}>المجموع</Text>
            <Text style={[col, {fontWeight: '700'}]}>{tot.absent}</Text>
            <Text style={[col, {fontWeight: '700'}]}>{tot.late}</Text>
            <Text style={[col, {fontWeight: '700'}]}>{tot.excused}</Text>
          </View>
        </Card>
      )}
      {notes.length > 0 && (
        <Card>
          <Heading>أسباب الغياب والتأخر</Heading>
          {notes.map((n, i) => <Muted key={i}>{n.name} — {n.day} ({STATUS_LABEL[n.status]}): {n.reason}</Muted>)}
        </Card>
      )}
      <Button label="مشاركة التقرير" onPress={share} disabled={!lines?.length}/>
    </>
  );
}

const chip = {minHeight: 40, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: '#d5dee7', backgroundColor: 'white', justifyContent: 'center'} as const;
const chipText = {fontWeight: '700' as const, color: '#24384a'};
const col = {width: 48, textAlign: 'center' as const, color: '#24384a'};
