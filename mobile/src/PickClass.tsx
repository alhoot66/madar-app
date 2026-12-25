import React, {useEffect, useState} from 'react';
import {ActivityIndicator} from 'react-native';
import {supabase} from './supabase';
import {Back, ErrorText, Heading, Muted, Row} from './ui';
import type {ClassRow, Screen} from './types';

const TITLES = {
  attendance: {title: 'الحضور والغياب', hint: 'اختر الفصل لرصد حضور اليوم'},
  behavior: {title: 'السلوك والمواظبة', hint: 'اختر الفصل لتسجيل ملاحظة سلوك'},
  report: {title: 'التقارير', hint: 'اختر الفصل لعرض تقرير الغياب الشهري'},
} as const;

export function PickClass({target, onBack, go}: {target: 'attendance' | 'behavior' | 'report'; onBack: () => void; go: (s: Screen) => void}) {
  const [rows, setRows] = useState<ClassRow[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    supabase.from('classes').select('id,name,stage').order('name').then(({data, error: e}) => {
      if (e) { setError('تعذر تحميل الفصول'); setRows([]); }
      else setRows(data ?? []);
    });
  }, []);

  return (
    <>
      <Back onPress={onBack}/>
      <Heading>{TITLES[target].title}</Heading>
      <Muted>{TITLES[target].hint}</Muted>
      <ErrorText>{error}</ErrorText>
      {rows === null ? <ActivityIndicator/> : rows.length === 0
        ? <Muted>لا توجد فصول بعد.</Muted>
        : rows.map(c => (
          <Row key={c.id} title={c.name} subtitle={c.stage ?? ''} onPress={() => go({name: target, classId: c.id, className: c.name})}/>
        ))}
    </>
  );
}
