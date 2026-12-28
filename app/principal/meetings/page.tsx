'use client';
import {useEffect, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {fetchAll} from '../../../lib/fetch-all';
import {PrincipalShell, cardStyle, btnStyle, inputStyle} from '../../_components/PrincipalShell';
import type {Theme} from '../../../lib/theme';

export default function MeetingsPage() {
  return <PrincipalShell title="قاعة الاجتماعات">{({profile, theme, girls}) => <Meetings t={theme} girls={girls} schoolId={profile.school_id}/>}</PrincipalShell>;
}

type Recipient = {teacher_id: string; seen_at: string | null; done_at: string | null; reply: string | null};
type Task = {id: string; title: string; details: string | null; due_date: string | null; created_at: string; meeting_task_recipients: Recipient[]};
type Teacher = {user_id: string; full_name: string | null};

const day = (s: string) => new Date(s).toLocaleDateString('ar-SA');

function Meetings({t, girls, schoolId}: {t: Theme; girls: boolean; schoolId: string}) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [due, setDue] = useState('');
  const [all, setAll] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function load() {
    const db = supabase();
    const [list, people] = await Promise.all([
      db.from('meeting_tasks').select('id,title,details,due_date,created_at,meeting_task_recipients(teacher_id,seen_at,done_at,reply)').order('created_at', {ascending: false}).limit(100),
      fetchAll<Teacher>((a, b) => db.from('profiles').select('user_id,full_name').eq('school_id', schoolId).eq('role', 'teacher').eq('active', true).order('full_name').order('user_id').range(a, b) as never).catch(() => []),
    ]);
    if (list.error) { setError('تعذر تحميل المهام. تأكد من تنفيذ ملف 066_meeting_tasks.sql في Supabase.'); return; }
    setTasks((list.data ?? []) as unknown as Task[]);
    setTeachers(people);
  }
  useEffect(() => { load(); }, []);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(''); setMsg('');
    const {error} = await supabase().rpc('send_meeting_task', {p_title: title, p_details: details || null, p_due: due || null, p_teachers: all ? null : picked});
    setBusy(false);
    if (error) { setError(error.message || 'تعذر إرسال المهمة'); return; }
    setTitle(''); setDetails(''); setDue(''); setPicked([]); setAll(true); setMsg('أُرسلت المهمة.'); load();
  }

  async function remove(id: string) {
    if (!confirm('حذف المهمة من عند الجميع؟')) return;
    const {error} = await supabase().from('meeting_tasks').delete().eq('id', id);
    if (error) setError('تعذر حذف المهمة'); else load();
  }

  const names = new Map(teachers.map(x => [x.user_id, x.full_name || '—']));
  const field: React.CSSProperties = {...inputStyle, width: '100%', boxSizing: 'border-box'};

  return <>
    <form onSubmit={send} style={{...cardStyle, display: 'grid', gap: 10}}>
      <label>المهمة<input required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} style={field}/></label>
      <label>التفاصيل (اختياري)<textarea rows={3} maxLength={2000} value={details} onChange={e => setDetails(e.target.value)} style={field}/></label>
      <label>آخر موعد (اختياري)<input type="date" value={due} onChange={e => setDue(e.target.value)} style={field}/></label>
      <label><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)}/> إرسال إلى جميع {girls ? 'المعلمات' : 'المعلمين'} ({teachers.length})</label>
      {!all && <div style={{display: 'flex', flexWrap: 'wrap', gap: 12, maxHeight: 220, overflow: 'auto'}}>
        {teachers.map(x => <label key={x.user_id}><input type="checkbox" checked={picked.includes(x.user_id)}
          onChange={e => setPicked(p => e.target.checked ? [...p, x.user_id] : p.filter(i => i !== x.user_id))}/> {x.full_name}</label>)}
      </div>}
      <button disabled={busy || !title.trim() || (!all && picked.length === 0)} style={btnStyle(t, true)}>{busy ? 'جارٍ الإرسال...' : 'إرسال المهمة'}</button>
      {msg && <p style={{color: '#1f6b45', margin: 0}}>{msg}</p>}
      {error && <p role="alert" style={{color: '#a12222', margin: 0}}>{error}</p>}
    </form>
    {tasks.map(k => {
      const r = k.meeting_task_recipients;
      return <section key={k.id} style={cardStyle}>
        <b>{k.title}</b>
        <div style={{fontSize: 13, color: '#64748b'}}>{day(k.created_at)}{k.due_date ? ` · آخر موعد ${day(k.due_date)}` : ''}</div>
        {k.details && <p style={{whiteSpace: 'pre-wrap'}}>{k.details}</p>}
        <details>
          <summary>أنجز {r.filter(x => x.done_at).length} من {r.length} · اطّلع {r.filter(x => x.seen_at).length}</summary>
          {r.map(x => <div key={x.teacher_id} style={{padding: '6px 0', borderBottom: '1px solid #e3e9ef'}}>
            {names.get(x.teacher_id) || '—'}: <b>{x.done_at ? 'أنجز ✅' : x.seen_at ? 'اطّلع' : 'لم يطّلع'}</b>
            {x.reply && <div style={{color: '#4a6072'}}>{x.reply}</div>}
          </div>)}
        </details>
        <button type="button" onClick={() => remove(k.id)} style={{...btnStyle(t), marginTop: 10}}>حذف المهمة</button>
      </section>;
    })}
  </>;
}
