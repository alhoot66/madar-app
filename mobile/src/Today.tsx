import React, {useEffect, useState} from 'react';
import {ActivityIndicator} from 'react-native';
import {supabase} from './supabase';
import {todayLocal, STATUS_LABEL} from './dates';
import {Back, Card, ErrorText, Heading, Muted} from './ui';
import type {Profile} from './types';

type Line = {name: string; className: string; status: string};

export function TodayAbsences({profile, onBack}: {profile: Profile; onBack: () => void}) {
  const [rows, setRows] = useState<Line[] | null>(null);
  const [error, setError] = useState('');
  const day = todayLocal();

  useEffect(() => {
    (async () => {
      const {data, error: e} = await supabase.from('attendance').select('student_id,status').eq('day', day).in('status', ['absent', 'late', 'excused']);
      if (e) { setError('تعذر تحميل غياب اليوم'); setRows([]); return; }
      const ids = [...new Set((data ?? []).map(r => r.student_id))];
      if (!ids.length) { setRows([]); return; }
      const [st, cl] = await Promise.all([
        supabase.from('students').select('id,full_name,class_id').in('id', ids),
        supabase.from('classes').select('id,name'),
      ]);
      const names = new Map((cl.data ?? []).map(c => [c.id, c.name]));
      const students = new Map((st.data ?? []).map(s => [s.id, s]));
      setRows((data ?? []).map(r => {
        const s = students.get(r.student_id);
        return {name: s?.full_name ?? 'طالب', className: names.get(s?.class_id ?? '') ?? '', status: r.status};
      }).sort((a, b) => a.className.localeCompare(b.className, 'ar') || a.name.localeCompare(b.name, 'ar')));
    })();
  }, [day]);

  return (
    <>
      <Back onPress={onBack}/>
      <Heading>غياب اليوم</Heading>
      <Muted>{profile.schools?.name} — {day}</Muted>
      <ErrorText>{error}</ErrorText>
      {rows === null ? <ActivityIndicator/> : rows.length === 0
        ? <Muted>لا غياب أو تأخر مسجّل اليوم بعد.</Muted>
        : rows.map((r, i) => (
          <Card key={`${r.name}-${i}`}>
            <Heading>{r.name}</Heading>
            <Muted>{r.className} — {STATUS_LABEL[r.status] ?? r.status}</Muted>
          </Card>
        ))}
    </>
  );
}
