import React, {useEffect, useState} from 'react';
import {ActivityIndicator} from 'react-native';
import {supabase} from './supabase';
import {classLoadError, loadClasses} from './classesApi';
import {Back, Button, ErrorText, Heading, Muted, Row} from './ui';
import type {ClassRow, Screen} from './types';

const TITLES = {
  attendance: {title: 'الحضور والغياب', hint: 'اختر الفصل لرصد حضور اليوم'},
  behavior: {title: 'السلوك والمواظبة', hint: 'اختر الفصل لتسجيل ملاحظة سلوك'},
  report: {title: 'التقارير', hint: 'اختر الفصل لعرض تقرير الغياب الشهري'},
} as const;

export function PickClass({schoolId, manager, target, onBack, go}: {schoolId: string; manager: boolean; target: 'attendance' | 'behavior' | 'report'; onBack: () => void; go: (s: Screen) => void}) {
  const [rows, setRows] = useState<ClassRow[] | null>(null);
  const [error, setError] = useState('');

  async function load() {
    setError('');
    try {
      const {data: {user}} = await supabase.auth.getUser();
      const list = await loadClasses(schoolId, {manager, teacherId: user?.id});
      if (!manager && list.length === 1) {
        go({name: target, classId: list[0].id, className: list[0].name});
        return;
      }
      setRows(list);
    } catch (e) {
      setRows(null);
      setError(classLoadError(e));
    }
  }
  useEffect(() => { load(); }, [schoolId, manager]);

  return (
    <>
      <Back onPress={onBack}/>
      <Heading>{TITLES[target].title}</Heading>
      <Muted>{TITLES[target].hint}</Muted>
      {error ? <><ErrorText>{error}</ErrorText><Button label="حاول مرة أخرى" onPress={load}/></> : null}
      {rows === null && !error ? <ActivityIndicator/> : null}
      {rows && rows.length === 0 ? <Muted>لا توجد فصول بعد.</Muted> : null}
      {rows?.map(c => (
        <Row key={c.id} title={c.name} subtitle={c.stage ?? ''} onPress={() => go({name: target, classId: c.id, className: c.name})}/>
      ))}
    </>
  );
}
