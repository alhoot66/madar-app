import React, {useEffect, useState} from 'react';
import {ActivityIndicator, Alert, Pressable, Text, View} from 'react-native';
import {supabase} from './supabase';
import {classLoadError, loadClasses, loadClassStudents, teacherOwnsClass} from './classesApi';
import {Back, Button, Card, ErrorText, Field, Heading, Muted, OkText, Row} from './ui';
import {DANGER, isManager} from './theme';
import type {ClassRow, Profile, Screen, Student} from './types';

export function Classes({profile, onBack, go}: {profile: Profile; onBack: () => void; go: (s: Screen) => void}) {
  const manager = isManager(profile.role);
  const [rows, setRows] = useState<ClassRow[] | null>(null);
  const [name, setName] = useState('');
  const [stage, setStage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  async function load() {
    setError('');
    try {
      const {data: {user}} = await supabase.auth.getUser();
      const list = await loadClasses(profile.school_id, {manager, teacherId: user?.id});
      if (!manager && list.length === 1) {
        go({name: 'class', classId: list[0].id, className: list[0].name});
        return;
      }
      setRows(list);
    } catch (e) {
      setRows(null);
      setError(classLoadError(e));
    }
  }
  useEffect(() => { load(); }, [profile.school_id]);

  async function add() {
    if (!name.trim() || !stage.trim()) return;
    setBusy(true); setError(''); setMsg('');
    const {error: e} = await supabase.from('classes').insert({school_id: profile.school_id, name: name.trim(), stage: stage.trim()});
    setBusy(false);
    if (e) { setError('تعذر إضافة الفصل'); return; }
    setName(''); setStage(''); setMsg('تمت إضافة الفصل'); load();
  }

  return (
    <>
      <Back onPress={onBack}/>
      <Heading>{manager ? 'الفصول' : 'فصولي'}</Heading>
      {error ? <><ErrorText>{error}</ErrorText><Button label="حاول مرة أخرى" onPress={load}/></> : null}
      {rows === null && !error ? <ActivityIndicator/> : null}
      {rows && rows.length === 0
        ? <Muted>{manager ? 'لا توجد فصول بعد. أضف أول فصل من الأسفل.' : `لا توجد فصول في المدرسة بعد.`}</Muted>
        : null}
      {rows?.map(c => <Row key={c.id} title={c.name} subtitle={c.stage ?? ''} onPress={() => go({name: 'class', classId: c.id, className: c.name})}/>)}
      {manager && (
        <Card>
          <Heading>إضافة فصل</Heading>
          <Field placeholder="اسم الفصل، مثال: أول متوسط / 1" value={name} onChangeText={setName}/>
          <Field placeholder="المرحلة، مثال: المتوسطة" value={stage} onChangeText={setStage}/>
          <Button label="إضافة الفصل" onPress={add} busy={busy} disabled={!name.trim() || !stage.trim()}/>
          <OkText>{msg}</OkText>
        </Card>
      )}
    </>
  );
}

export function ClassHome({profile, classId, className, onBack, go}: {
  profile: Profile; classId: string; className: string; onBack: () => void; go: (s: Screen) => void;
}) {
  const manager = isManager(profile.role);
  const [students, setStudents] = useState<Student[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  async function load() {
    setError('');
    try {
      if (!await teacherOwnsClass(profile, classId)) { setStudents([]); setError('هذا الفصل ليس من فصولك'); return; }
      setStudents(await loadClassStudents(classId));
    } catch {
      setStudents(null);
      setError('تعذر تحميل طلاب الفصل');
    }
  }
  useEffect(() => { load(); }, [classId]);

  async function addStudents() {
    const names = text.split(/\r?\n/).map(l => l.replace(/^[\s\d\-.)٠-٩]+/, '').replace(/\s+/g, ' ').trim()).filter(n => /[\p{L}]/u.test(n));
    const existing = new Set((students ?? []).map(s => s.full_name));
    const fresh = [...new Set(names.filter(n => !existing.has(n)))];
    if (!fresh.length) { setError('لا أسماء جديدة للحفظ'); return; }
    setBusy(true); setError(''); setMsg('');
    const {error: e} = await supabase.from('students').upsert(
      fresh.map(full_name => ({school_id: profile.school_id, class_id: classId, full_name})),
      {onConflict: 'class_id,full_name', ignoreDuplicates: true},
    );
    setBusy(false);
    if (e) { setError('تعذر حفظ الطلاب'); return; }
    setText(''); setMsg(`تمت إضافة ${fresh.length}`); load();
  }

  function removeStudent(s: Student) {
    Alert.alert('حذف الطالب', `حذف ${s.full_name} من الفصل؟`, [
      {text: 'إلغاء', style: 'cancel'},
      {text: 'حذف', style: 'destructive', onPress: async () => {
        const {error: e} = await supabase.from('students').delete().eq('id', s.id);
        if (!e) { load(); return; }
        if (e.code !== '23503') { setError('تعذر الحذف'); return; }
        Alert.alert('سجل محفوظ', `${s.full_name} له سجل حضور أو سلوك. هل نخرجه من القوائم مع بقاء سجله؟`, [
          {text: 'إلغاء', style: 'cancel'},
          {text: 'إخفاء', style: 'destructive', onPress: async () => {
            const {error: leave} = await supabase.rpc('student_leave', {p_student_id: s.id});
            if (leave) setError('تعذر إخراج الطالب. قد تحتاج الإدارة تحديث قاعدة البيانات.');
            else { setMsg(`خرج ${s.full_name} من القوائم، وسجله محفوظ.`); load(); }
          }},
        ]);
      }},
    ]);
  }

  return (
    <>
      <Back onPress={onBack}/>
      <Heading>{className}</Heading>
      <Muted>{students ? `${students.length} طالب` : 'جارٍ التحميل...'}</Muted>
      <Row title="تسجيل الغياب" subtitle="رصد الحضور بالحصة" onPress={() => go({name: 'attendance', classId, className})}/>
      <Row title="السلوك" subtitle="ملاحظات إيجابية وسلبية" onPress={() => go({name: 'behavior', classId, className})}/>
      <Row title="تقرير الغياب الشهري" onPress={() => go({name: 'report', classId, className})}/>
      {manager && (
        <Card>
          <Heading>إضافة طلاب</Heading>
          <Muted>الصق الأسماء، اسم في كل سطر. لا تلصق أرقام الهوية.</Muted>
          <Field multiline value={text} onChangeText={setText} placeholder="انسخ عمود الأسماء والصقه هنا" style={{minHeight: 120, textAlignVertical: 'top'}}/>
          <Button label="إضافة الأسماء" onPress={addStudents} busy={busy} disabled={!text.trim()}/>
        </Card>
      )}
      <OkText>{msg}</OkText>
      {error ? <><ErrorText>{error}</ErrorText><Button label="حاول مرة أخرى" onPress={load}/></> : null}
      <Heading>الطلاب</Heading>
      {students === null && !error ? <ActivityIndicator/> : null}
      {students && students.length === 0
        ? <Muted>لا يوجد طلاب في هذا الفصل بعد.</Muted>
        : students?.map(s => (
          <View key={s.id} style={{gap: 6}}>
            <Row title={s.full_name} subtitle="ملاحظة بمساعدة الذكاء الاصطناعي" onPress={() => go({name: 'notes', classId, className, studentId: s.id, studentName: s.full_name})}/>
            {manager && (
              <Pressable accessibilityRole="button" onPress={() => removeStudent(s)} style={{alignSelf: 'flex-end', minHeight: 36, justifyContent: 'center'}}>
                <Text style={{color: DANGER, fontWeight: '700'}}>حذف من الفصل</Text>
              </Pressable>
            )}
          </View>
        ))}
    </>
  );
}
