import React, {useEffect, useState} from 'react';
import {ActivityIndicator, Alert, Pressable, Text, View} from 'react-native';
import {supabase} from './supabase';
import {Back, Button, Card, ErrorText, Field, Heading, Muted, OkText, OutlineButton} from './ui';
import {BRAND, isManager, rtlRow, rtlText} from './theme';
import type {Profile} from './types';

type Recipient = {teacher_id: string; seen_at: string | null; done_at: string | null; reply: string | null};
type Task = {id: string; title: string; details: string | null; due_date: string | null; created_at: string; meeting_task_recipients: Recipient[]};
type Teacher = {user_id: string; full_name: string | null};

const day = (s: string) => new Date(s).toLocaleDateString('ar-SA');

export function Meetings({profile, onBack}: {profile: Profile; onBack: () => void}) {
  const manager = isManager(profile.role);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [me, setMe] = useState('');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [open, setOpen] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function load() {
    const {data: {user}} = await supabase.auth.getUser();
    if (!user) return;
    setMe(user.id);
    const {data, error: e} = await supabase.from('meeting_tasks')
      .select('id,title,details,due_date,created_at,meeting_task_recipients(teacher_id,seen_at,done_at,reply)')
      .order('created_at', {ascending: false}).limit(80);
    if (e) { setError('تعذر تحميل المهام.'); setTasks([]); return; }
    const list = (data ?? []) as unknown as Task[];
    setTasks(list);
    if (manager) {
      const {data: people} = await supabase.from('profiles').select('user_id,full_name')
        .eq('school_id', profile.school_id).eq('role', 'teacher').eq('active', true).order('full_name');
      setTeachers((people ?? []) as Teacher[]);
    } else {
      await Promise.all(list.filter(k => k.meeting_task_recipients.some(r => r.teacher_id === user.id && !r.seen_at))
        .map(k => supabase.rpc('answer_meeting_task', {p_task: k.id})));
    }
  }
  useEffect(() => { load(); }, []);

  async function send() {
    setBusy(true); setError(''); setMsg('');
    // بلا اختيار = الجميع
    const {error: e} = await supabase.rpc('send_meeting_task', {p_title: title, p_details: details || null, p_due: null, p_teachers: picked.length ? picked : null});
    setBusy(false);
    if (e) { setError(e.message || 'تعذر إرسال المهمة'); return; }
    setTitle(''); setDetails(''); setPicked([]); setMsg('أُرسلت المهمة.'); load();
  }

  function remove(id: string) {
    Alert.alert('حذف المهمة', 'حذف المهمة من عند الجميع؟', [
      {text: 'إلغاء', style: 'cancel'},
      {text: 'حذف', style: 'destructive', onPress: async () => {
        const {error: e} = await supabase.from('meeting_tasks').delete().eq('id', id);
        if (e) setError('تعذر حذف المهمة'); else load();
      }},
    ]);
  }

  async function answer(id: string, done: boolean, reply: string | null) {
    setBusy(true); setError('');
    const {error: e} = await supabase.rpc('answer_meeting_task', {p_task: id, p_done: done, p_reply: reply});
    setBusy(false);
    if (e) setError('تعذر حفظ الرد'); else load();
  }

  return (
    <>
      <Back onPress={onBack}/>
      <Heading>قاعة الاجتماعات</Heading>
      {manager && (
        <Card>
          <Field value={title} onChangeText={setTitle} placeholder="المهمة" maxLength={200}/>
          <Field value={details} onChangeText={setDetails} placeholder="التفاصيل (اختياري)" multiline maxLength={2000} style={{minHeight: 80, textAlignVertical: 'top'}}/>
          <Muted>{picked.length ? `المحدد: ${picked.length}` : 'ترسل للجميع. اضغط على الأسماء لتحديد معلمين.'}</Muted>
          <View style={{flexDirection: rtlRow, flexWrap: 'wrap', gap: 8}}>
            {teachers.map(x => {
              const on = picked.includes(x.user_id);
              return (
                <Pressable key={x.user_id} accessibilityRole="checkbox" accessibilityState={{checked: on}}
                  onPress={() => setPicked(p => on ? p.filter(i => i !== x.user_id) : [...p, x.user_id])}
                  style={{paddingHorizontal: 10, minHeight: 36, borderRadius: 10, borderWidth: 1, borderColor: BRAND, backgroundColor: on ? BRAND : 'white', justifyContent: 'center'}}>
                  <Text style={{color: on ? 'white' : BRAND}}>{x.full_name}</Text>
                </Pressable>
              );
            })}
          </View>
          <Button label="إرسال المهمة" onPress={send} busy={busy} disabled={!title.trim()}/>
        </Card>
      )}
      <OkText>{msg}</OkText>
      <ErrorText>{error}</ErrorText>
      {tasks === null ? <ActivityIndicator/> : tasks.length === 0 ? <Muted>لا مهام بعد.</Muted> : tasks.map(k => {
        const rs = k.meeting_task_recipients;
        const mine = rs.find(r => r.teacher_id === me);
        const reply = replies[k.id] ?? mine?.reply ?? '';
        return (
          <Card key={k.id}>
            <Text style={{fontWeight: '700', ...rtlText}}>{k.title}{mine?.done_at ? ' ✅' : ''}</Text>
            <Muted>{day(k.created_at)}{k.due_date ? ` · آخر موعد ${day(k.due_date)}` : ''}</Muted>
            {!!k.details && <Muted>{k.details}</Muted>}
            {manager ? (
              <>
                <OutlineButton label={`أنجز ${rs.filter(r => r.done_at).length} من ${rs.length}`} onPress={() => setOpen(open === k.id ? '' : k.id)}/>
                {open === k.id && rs.map(r => (
                  <Muted key={r.teacher_id}>{teachers.find(x => x.user_id === r.teacher_id)?.full_name || '—'}: {r.done_at ? 'أنجز ✅' : r.seen_at ? 'اطّلع' : 'لم يطّلع'}{r.reply ? ` — ${r.reply}` : ''}</Muted>
                ))}
                <Button danger label="حذف المهمة" onPress={() => remove(k.id)}/>
              </>
            ) : (
              <>
                <Field value={reply} onChangeText={v => setReplies(n => ({...n, [k.id]: v}))} placeholder="ردك (اختياري)" maxLength={1000}/>
                <Button label={mine?.done_at ? 'تحديث الرد' : 'تم الإنجاز'} onPress={() => answer(k.id, true, reply)} busy={busy}/>
                {!!mine?.done_at && <OutlineButton label="تراجع" onPress={() => answer(k.id, false, reply)}/>}
              </>
            )}
          </Card>
        );
      })}
    </>
  );
}
