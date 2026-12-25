import React, {useState} from 'react';
import {ActivityIndicator, Pressable, Share, Text, View} from 'react-native';
import {supabase} from './supabase';
import {Back, Button, ErrorText, Field, Heading, Muted, OutlineButton} from './ui';
import {BRAND, rtlRow, rtlText} from './theme';

type Kind = 'report' | 'parent';

export function StudentNote({studentId, studentName, onBack}: {studentId: string; studentName: string; onBack: () => void}) {
  const [kind, setKind] = useState<Kind>('report');
  const [notes, setNotes] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = notes.trim().length >= 3;

  async function generate() {
    setBusy(true); setError('');
    const {data, error: e} = await supabase.functions.invoke('student-comment', {body: {student_id: studentId, notes, kind}});
    setBusy(false);
    if (e) {
      let message = 'تعذر الاتصال بخدمة الكتابة. تحقق من الإنترنت وحاول مرة أخرى.';
      try { const body = await (e as {context?: Response}).context?.json(); if (body?.error) message = body.error; } catch { /* الرسالة الافتراضية */ }
      setError(message);
      return;
    }
    setText(data?.text ?? '');
  }

  const tab = (k: Kind, label: string) => (
    <Pressable accessibilityRole="button" accessibilityState={{selected: kind === k}} onPress={() => setKind(k)}
      style={{flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: kind === k ? BRAND : '#d5dee7', backgroundColor: kind === k ? BRAND : 'white', alignItems: 'center', justifyContent: 'center'}}>
      <Text style={{fontWeight: '700', color: kind === k ? 'white' : '#24384a'}}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{gap: 12}}>
      <Back onPress={onBack}/>
      <Heading>ملاحظة عن {studentName}</Heading>
      <View style={{flexDirection: rtlRow, gap: 8}}>
        {tab('report', 'تعليق للشهادة')}
        {tab('parent', 'رسالة لولي الأمر')}
      </View>
      <Text style={{fontWeight: '700', color: '#24384a', ...rtlText}}>اكتب نقاطًا قصيرة عن الطالب</Text>
      <Field style={{minHeight: 110, textAlignVertical: 'top'}} multiline maxLength={1200} value={notes} onChangeText={setNotes}
        placeholder="مثال: مشارك في الحصة، خطه جميل، يتأخر في تسليم الواجبات"/>
      <Muted>لا تكتب أسماء ولا أرقام هوية أو جوال. إن كتبت اسم الطالب يُحذف تلقائيًا قبل الإرسال. راجع النص قبل استخدامه.</Muted>
      <Button label={text ? 'اكتب صياغة أخرى' : 'اكتب الملاحظة'} onPress={generate} busy={busy} disabled={!ready}/>
      <ErrorText>{error}</ErrorText>
      {!!text && (
        <>
          <Text style={{fontWeight: '700', color: '#24384a', ...rtlText}}>النص (يمكنك تعديله)</Text>
          <Field style={{minHeight: 140, textAlignVertical: 'top'}} multiline value={text} onChangeText={setText}/>
          <OutlineButton label="مشاركة أو نسخ النص" onPress={() => Share.share({message: text}).catch(() => {})}/>
        </>
      )}
      {busy && !text ? <ActivityIndicator/> : null}
    </View>
  );
}
