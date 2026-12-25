import React, {useEffect, useState} from 'react';
import {ActivityIndicator, Alert, Pressable, Text, View} from 'react-native';
import {supabase} from './supabase';
import {Back, Button, Card, ErrorText, Field, Heading, Muted, OkText} from './ui';
import {BRAND, isManager, rtlRow, rtlText} from './theme';
import type {Profile} from './types';

const TYPES = [
  {value: 'leave', label: 'استئذان أو إجازة'},
  {value: 'lesson_plan', label: 'اعتماد خطة دروس'},
  {value: 'exam', label: 'اعتماد اختبار أو أسئلة'},
  {value: 'activity', label: 'نشاط أو رحلة'},
  {value: 'grades', label: 'اعتماد درجات أو كشف'},
  {value: 'other', label: 'طلب آخر'},
];
const STATUS: Record<string, string> = {pending: 'بانتظار الاعتماد', approved: 'معتمد', rejected: 'مرفوض'};
const typeLabel = (v?: string | null) => TYPES.find(t => t.value === v)?.label ?? (v || 'طلب');

type Req = {id: string; requested_by: string; request_type: string | null; title: string | null; details: string | null; status: string; decision_note: string | null; created_at: string};

export function Approvals({profile, onBack}: {profile: Profile; onBack: () => void}) {
  const manager = isManager(profile.role);
  const [rows, setRows] = useState<Req[] | null>(null);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [me, setMe] = useState('');
  const [type, setType] = useState(TYPES[0].value);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function load() {
    const {data: {user}} = await supabase.auth.getUser();
    setMe(user?.id ?? '');
    let q = supabase.from('approval_requests').select('id,requested_by,request_type,title,details,status,decision_note,created_at').order('created_at', {ascending: false}).limit(80);
    if (!manager && user) q = q.eq('requested_by', user.id);
    const {data, error: e} = await q;
    if (e) { setError('تعذر تحميل الطلبات. قد تحتاج الإدارة تفعيل الاعتماد في قاعدة البيانات.'); setRows([]); return; }
    setRows((data ?? []) as Req[]);
    if (manager) {
      const {data: people} = await supabase.from('profiles').select('user_id,full_name');
      setNames(new Map((people ?? []).map(p => [p.user_id as string, p.full_name as string])));
    }
  }
  useEffect(() => { load(); }, []);

  async function submit() {
    if (!title.trim()) return;
    setBusy(true); setError(''); setMsg('');
    const {data: {user}} = await supabase.auth.getUser();
    if (!user) { setBusy(false); setError('انتهت جلسة الدخول.'); return; }
    const {error: e} = await supabase.from('approval_requests').insert({
      school_id: profile.school_id, requested_by: user.id, request_type: type, title: title.trim(), details: details.trim() || null, status: 'pending',
    });
    setBusy(false);
    if (e) { setError('تعذر إرسال الطلب.'); return; }
    setTitle(''); setDetails(''); setMsg('أُرسل الطلب.'); load();
  }

  function cancel(id: string) {
    Alert.alert('سحب الطلب', 'سحب هذا الطلب؟', [
      {text: 'إلغاء', style: 'cancel'},
      {text: 'سحب', style: 'destructive', onPress: async () => {
        const {error: e} = await supabase.from('approval_requests').delete().eq('id', id).eq('status', 'pending');
        if (e) setError('تعذر سحب الطلب'); else load();
      }},
    ]);
  }

  async function decide(id: string, approve: boolean) {
    setBusy(true); setError('');
    const {error: e} = await supabase.rpc('decide_approval_request', {p_id: id, p_approve: approve, p_note: (notes[id] ?? '').trim() || null});
    setBusy(false);
    if (e) setError(e.message || 'تعذر حفظ القرار'); else load();
  }

  return (
    <>
      <Back onPress={onBack}/>
      <Heading>{manager ? 'الاعتمادات' : 'طلب اعتماد'}</Heading>
      {!manager && (
        <Card>
          <Muted>نوع الطلب</Muted>
          <View style={{flexDirection: rtlRow, flexWrap: 'wrap', gap: 8}}>
            {TYPES.map(t => (
              <Pressable key={t.value} onPress={() => setType(t.value)} style={{paddingHorizontal: 10, minHeight: 36, borderRadius: 10, borderWidth: 1, borderColor: type === t.value ? BRAND : '#d5dee7', backgroundColor: type === t.value ? BRAND : 'white', justifyContent: 'center'}}>
                <Text style={{color: type === t.value ? 'white' : '#24384a', fontWeight: '700'}}>{t.label}</Text>
              </Pressable>
            ))}
          </View>
          <Field value={title} onChangeText={setTitle} placeholder="العنوان" maxLength={200}/>
          <Field value={details} onChangeText={setDetails} placeholder="التفاصيل (اختياري)" multiline maxLength={2000} style={{minHeight: 80, textAlignVertical: 'top'}}/>
          <Button label="إرسال إلى الإدارة" onPress={submit} busy={busy} disabled={!title.trim()}/>
        </Card>
      )}
      <OkText>{msg}</OkText>
      <ErrorText>{error}</ErrorText>
      {rows === null ? <ActivityIndicator/> : rows.length === 0 ? <Muted>لا طلبات بعد.</Muted> : rows.map(r => (
        <Card key={r.id}>
          <View style={{flexDirection: rtlRow, justifyContent: 'space-between', gap: 8}}>
            <Text style={{flex: 1, fontWeight: '700', ...rtlText}}>{r.title || typeLabel(r.request_type)}</Text>
            <Text style={{fontWeight: '700', color: r.status === 'approved' ? '#1f6b45' : r.status === 'rejected' ? '#a12222' : '#b26a00'}}>{STATUS[r.status] ?? r.status}</Text>
          </View>
          <Muted>{typeLabel(r.request_type)} · {new Date(r.created_at).toLocaleDateString('ar-SA')}{manager ? ` · ${names.get(r.requested_by) || 'معلم'}` : ''}</Muted>
          {!!r.details && <Muted>{r.details}</Muted>}
          {!!r.decision_note && <Muted>ملاحظة الإدارة: {r.decision_note}</Muted>}
          {!manager && r.status === 'pending' && <Button label="سحب الطلب" onPress={() => cancel(r.id)}/>}
          {manager && r.status === 'pending' && r.requested_by !== me && (
            <>
              <Field value={notes[r.id] ?? ''} onChangeText={v => setNotes(n => ({...n, [r.id]: v}))} placeholder="ملاحظة القرار (اختياري)"/>
              <View style={{flexDirection: rtlRow, gap: 8}}>
                <View style={{flex: 1}}><Button label="اعتماد" onPress={() => decide(r.id, true)} busy={busy}/></View>
                <View style={{flex: 1}}><Button danger label="رفض" onPress={() => decide(r.id, false)} busy={busy}/></View>
              </View>
            </>
          )}
          {manager && r.status === 'pending' && r.requested_by === me && <Muted>طلبك أنت، يعتمده مدير أو وكيل آخر.</Muted>}
        </Card>
      ))}
    </>
  );
}
