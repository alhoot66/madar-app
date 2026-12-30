'use client';
import {useEffect, useState} from 'react';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';
import {HomeLink} from '../_components/HomeLink';

type Task = {id: string; title: string; details: string | null; due_date: string | null; created_at: string};
type Mine = {task_id: string; done_at: string | null; reply: string | null; meeting_tasks: Task};

const day = (s: string) => new Date(s).toLocaleDateString('ar-SA');

/** «قاعة الاجتماعات» عند المعلم: المهام المرسلة إليه. فتح الصفحة يسجّل الاطلاع. */
export default function Meetings() {
  const {ready, profile, theme: t} = useSchool();
  const [rows, setRows] = useState<Mine[] | null>(null);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  async function load() {
    const db = supabase();
    const {data: {user}} = await db.auth.getUser();
    if (!user) return;
    const {data, error} = await db.from('meeting_task_recipients')
      .select('task_id,done_at,reply,seen_at,meeting_tasks(id,title,details,due_date,created_at)').eq('teacher_id', user.id);
    if (error) { setError('تعذر تحميل المهام.'); setRows([]); return; }
    const list = (data ?? []) as unknown as (Mine & {seen_at: string | null})[];
    list.sort((a, b) => b.meeting_tasks.created_at.localeCompare(a.meeting_tasks.created_at));
    setRows(list);
    await Promise.all(list.filter(x => !x.seen_at).map(x => db.rpc('answer_meeting_task', {p_task: x.task_id})));
  }
  useEffect(() => { if (ready) load(); }, [ready]);

  async function answer(row: Mine, done: boolean) {
    setError('');
    const {error} = await supabase().rpc('answer_meeting_task', {p_task: row.task_id, p_done: done, p_reply: replies[row.task_id] ?? row.reply});
    if (error) setError('تعذر حفظ الرد'); else load();
  }

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  return (
    <main style={{maxWidth: 620, margin: 'auto', padding: 20}}>
      <HomeLink role={profile?.role} theme={t}/>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0, fontSize: 24}}>قاعة الاجتماعات</h1>
        <p style={{margin: '6px 0 0'}}>{profile?.schools?.name}</p>
      </div>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      {rows?.length === 0 && <p style={{color: '#4a6072'}}>لا مهام بعد.</p>}
      {rows?.map(r => (
        <div key={r.task_id} style={{background: 'white', borderRadius: 14, padding: 14, marginTop: 12}}>
          <b>{r.meeting_tasks.title}</b> {r.done_at && '✅'}
          <div style={{fontSize: 13, color: '#64748b'}}>{day(r.meeting_tasks.created_at)}{r.meeting_tasks.due_date ? ` · آخر موعد ${day(r.meeting_tasks.due_date)}` : ''}</div>
          {r.meeting_tasks.details && <p style={{whiteSpace: 'pre-wrap'}}>{r.meeting_tasks.details}</p>}
          <input placeholder="ردك (اختياري)" maxLength={1000} value={replies[r.task_id] ?? r.reply ?? ''}
            onChange={e => setReplies(n => ({...n, [r.task_id]: e.target.value}))}
            style={{width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 10, border: '1px solid #b9cbd8', fontFamily: 'inherit', margin: '8px 0'}}/>
          <button type="button" onClick={() => answer(r, true)} style={{padding: '10px 16px', border: 0, borderRadius: 10, background: t.primary, color: 'white', fontFamily: 'inherit', fontWeight: 700}}>{r.done_at ? 'تحديث الرد' : 'تم الإنجاز'}</button>
          {r.done_at && <button type="button" onClick={() => answer(r, false)} style={{marginInlineStart: 8}}>تراجع</button>}
        </div>
      ))}
    </main>
  );
}
