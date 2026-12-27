import React, {useEffect, useState} from 'react';
import {ActivityIndicator, Alert, Pressable, Text, View} from 'react-native';
import {supabase} from './supabase';
import {Back, Button, Card, ErrorText, Field, Heading, Muted, OkText} from './ui';
import {BRAND, DANGER, OK, isManager, rtlRow, rtlText} from './theme';
import type {Profile, Student} from './types';
import {stageKey} from './stageKey';

type Row = {id: string; student_id: string; category: 'positive' | 'negative'; points: number; notes: string | null; created_at: string; recorded_by: string};

export function Behavior({profile, classId, className, onBack}: {profile: Profile; classId: string; className: string; onBack: () => void}) {
  const canManage = isManager(profile.role);
  const [me, setMe] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [studentId, setStudentId] = useState('');
  const [category, setCategory] = useState<'positive' | 'negative'>('positive');
  const [points, setPoints] = useState('1');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [classStage, setClassStage] = useState('');

  async function load() {
    const {teacherOwnsClass} = await import('./classesApi');
    if (!await teacherOwnsClass(profile, classId)) { setError('هذا الفصل ليس من فصولك'); setLoading(false); return; }
    const [c, s, {data: {user}}] = await Promise.all([
      supabase.from('classes').select('stage').eq('id', classId).single(),
      supabase.from('students').select('id,full_name').eq('class_id', classId).order('full_name'),
      supabase.auth.getUser(),
    ]);
    if (s.error) { setError('تعذر تحميل الفصل'); setLoading(false); return; }
    setClassStage((c.data as {stage?: string | null} | null)?.stage ?? '');
    setMe(user?.id ?? ''); setStudents(s.data ?? []);
    const ids = (s.data ?? []).map(x => x.id);
    if (ids.length) {
      const {data} = await supabase.from('behavior').select('id,student_id,category,points,notes,created_at,recorded_by').in('student_id', ids).order('created_at', {ascending: false}).limit(50);
      setRows((data ?? []) as Row[]);
    } else setRows([]);
    setLoading(false);
  }
  useEffect(() => { load(); }, [classId]);

  const nameOf = (sid: string) => students.find(s => s.id === sid)?.full_name ?? '';

  async function add() {
    const pts = Number(points);
    if (!studentId || !(pts > 0) || pts > 100) { setError('اختر الطالب واكتب عدد نقاط صحيحًا (1 إلى 100)'); return; }
    setBusy(true); setError(''); setMsg('');
    const {error: e} = await supabase.from('behavior').insert({
      school_id: profile.school_id, student_id: studentId, category, points: pts, notes: notes.trim() || null, recorded_by: me,
    });
    setBusy(false);
    if (e) { setError('تعذر حفظ الملاحظة. حاول مرة أخرى.'); return; }
    setMsg('تم الحفظ'); setNotes(''); load();
  }

  function remove(r: Row) {
    Alert.alert('حذف الملاحظة', 'حذف هذه الملاحظة؟', [
      {text: 'إلغاء', style: 'cancel'},
      {text: 'حذف', style: 'destructive', onPress: async () => {
        const {error: e} = await supabase.from('behavior').delete().eq('id', r.id);
        if (e) setError('تعذر الحذف'); else load();
      }},
    ]);
  }

  if (loading) return <><Back onPress={onBack}/><ActivityIndicator/></>;
  return (
    <>
      <Back onPress={onBack}/>
      <Heading>السلوك</Heading>
      <Muted>فصل: {className}{classStage ? ` — ${stageKey(classStage)}` : ''}</Muted>
      <Card>
        <Muted>اختر الطالب</Muted>
        {students.map(s => (
          <Pressable key={s.id} onPress={() => setStudentId(s.id)} style={{paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#eef2f6'}}>
            <Text style={{...rtlText, fontWeight: studentId === s.id ? '800' : '500', color: studentId === s.id ? BRAND : '#24384a'}}>{s.full_name}</Text>
          </Pressable>
        ))}
        {students.length === 0 && <Muted>لا يوجد طلاب في هذا الفصل.</Muted>}
        <View style={{flexDirection: rtlRow, gap: 8}}>
          {(['positive', 'negative'] as const).map(c => (
            <Pressable key={c} onPress={() => setCategory(c)} style={{flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1.5, borderColor: c === 'positive' ? OK : DANGER, backgroundColor: category === c ? (c === 'positive' ? OK : DANGER) : 'white', alignItems: 'center', justifyContent: 'center'}}>
              <Text style={{fontWeight: '700', color: category === c ? 'white' : (c === 'positive' ? OK : DANGER)}}>{c === 'positive' ? 'سلوك إيجابي' : 'سلوك سلبي'}</Text>
            </Pressable>
          ))}
        </View>
        <Field keyboardType="number-pad" value={points} onChangeText={setPoints} placeholder="النقاط"/>
        <Field value={notes} onChangeText={setNotes} placeholder="ملاحظة (اختياري)" multiline style={{minHeight: 80, textAlignVertical: 'top'}}/>
        <Button label="حفظ" onPress={add} busy={busy}/>
        <OkText>{msg}</OkText>
        <ErrorText>{error}</ErrorText>
      </Card>
      <Heading>آخر الملاحظات</Heading>
      {rows.length === 0 && <Muted>لا توجد ملاحظات بعد.</Muted>}
      {rows.map(r => (
        <Card key={r.id} style={{borderRightWidth: 5, borderRightColor: r.category === 'positive' ? OK : DANGER}}>
          <View style={{flexDirection: rtlRow, justifyContent: 'space-between'}}>
            <Text style={{fontWeight: '700', ...rtlText}}>{nameOf(r.student_id)}</Text>
            <Text style={{color: r.category === 'positive' ? OK : DANGER, fontWeight: '700'}}>{r.category === 'positive' ? '+' : '−'}{r.points}</Text>
          </View>
          {!!r.notes && <Muted>{r.notes}</Muted>}
          <View style={{flexDirection: rtlRow, justifyContent: 'space-between'}}>
            <Muted>{new Date(r.created_at).toLocaleDateString('ar-SA')}</Muted>
            {(canManage || r.recorded_by === me) && (
              <Pressable onPress={() => remove(r)}><Text style={{color: DANGER, fontWeight: '700'}}>حذف</Text></Pressable>
            )}
          </View>
        </Card>
      ))}
    </>
  );
}
