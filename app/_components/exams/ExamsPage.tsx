'use client';
// قسم الاختبارات: فترة الاختبارات ← الجدول ← اللجان وأرقام الجلوس ← الملاحظة ← الغياب ← النماذج ← التصدير ومشاركة ولي الأمر.
import {useState} from 'react';
import {supabase} from '../../../lib/supabase';
import type {Theme} from '../../../lib/theme';
import {btnStyle, cardStyle, inputStyle} from '../PrincipalShell';
import {useExamData} from './data';
import {ScheduleTab} from './ScheduleTab';
import {RoomsTab} from './RoomsTab';
import {InvigilationTab} from './InvigilationTab';
import {AbsencesTab} from './AbsencesTab';
import {FormsTab} from './FormsTab';
import {ShareTab} from './ShareTab';

export type TabProps = {d: ReturnType<typeof useExamData>; t: Theme; girls: boolean; school?: string | null};

const TABS = [
  {k: 'schedule', label: '١. جدول الاختبارات'},
  {k: 'rooms', label: '٢. اللجان وأرقام الجلوس'},
  {k: 'invig', label: '٣. الملاحظة'},
  {k: 'absences', label: '٤. غياب الاختبارات'},
  {k: 'forms', label: '٥. المحاضر والنماذج'},
  {k: 'share', label: '٦. التصدير ومشاركة ولي الأمر'},
] as const;

export function ExamsPage({theme: t, girls, schoolId, school}: {theme: Theme; girls: boolean; schoolId: string; school?: string | null}) {
  const d = useExamData(schoolId);
  const [tab, setTab] = useState<(typeof TABS)[number]['k']>('schedule');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);

  async function createTerm() {
    const v = title.trim();
    if (!v) return;
    setBusy(true); d.setError('');
    const {data, error} = await supabase().from('exam_terms').insert({school_id: schoolId, title: v}).select('id').single();
    setBusy(false);
    if (error) { d.setError(`تعذر إنشاء فترة الاختبارات: ${error.message}`); return; }
    setTitle('');
    await d.reloadTerms((data as {id: string}).id);
  }

  async function saveTerm(patch: Record<string, unknown>) {
    if (!d.term) return;
    const {error} = await supabase().from('exam_terms').update(patch).eq('id', d.term.id);
    if (error) d.setError(`تعذر الحفظ: ${error.message}`); else d.reloadTerms();
  }

  async function deleteTerm() {
    if (!d.term || !window.confirm(`حذف «${d.term.title}» بكل جدولها ولجانها وملاحظتها وغيابها؟`)) return;
    const {error} = await supabase().from('exam_terms').delete().eq('id', d.term.id);
    if (error) d.setError(`تعذر الحذف: ${error.message}`); else { setEditing(false); d.reloadTerms(''); }
  }

  if (!d.loaded) return <p>جارٍ التحميل...</p>;

  return (
    <>
      {d.error && <p role="alert" style={{color: '#a12222'}}>{d.error}</p>}

      <section className="no-print" style={cardStyle}>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center'}}>
          <b>فترة الاختبارات:</b>
          {d.terms.length > 0 && (
            <select aria-label="فترة الاختبارات" value={d.termId} onChange={e => d.setTermId(e.target.value)} style={{...inputStyle, minWidth: 260}}>
              {d.terms.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}
            </select>
          )}
          {d.term && <button type="button" onClick={() => setEditing(v => !v)} style={btnStyle(t)}>{editing ? 'إغلاق الإعدادات' : 'الإعدادات'}</button>}
        </div>
        {editing && d.term && (
          <div style={{display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginTop: 12, padding: 12, borderRadius: 12, background: t.soft}}>
            <label>الاسم: <input defaultValue={d.term.title} onBlur={e => e.target.value.trim() && e.target.value !== d.term!.title && saveTerm({title: e.target.value.trim()})} style={{...inputStyle, minWidth: 240}}/></label>
            <label>أول رقم جلوس: <input type="number" min={1} defaultValue={d.term.start_seat} onBlur={e => Number(e.target.value) > 0 && saveTerm({start_seat: Number(e.target.value)})} style={{...inputStyle, width: 110}}/></label>
            <label>عدد الملاحظين في كل لجنة:{' '}
              <select value={d.term.invigilators_per_room} onChange={e => saveTerm({invigilators_per_room: Number(e.target.value)})} style={inputStyle}>
                {[1, 2, 3].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <button type="button" onClick={deleteTerm} style={{...btnStyle(t), borderColor: '#a12222', color: '#a12222'}}>حذف الفترة</button>
          </div>
        )}
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12}}>
          <input aria-label="اسم فترة جديدة" placeholder="مثال: اختبارات نهاية الفصل الدراسي الأول 1448هـ" value={title} onChange={e => setTitle(e.target.value)} style={{...inputStyle, flex: 1, minWidth: 240}}/>
          <button type="button" disabled={busy || !title.trim()} onClick={createTerm} style={btnStyle(t, true)}>إنشاء فترة اختبارات جديدة</button>
        </div>
      </section>

      {d.term && (
        <>
          <nav className="no-print" style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16}}>
            {TABS.map(x => (
              <button key={x.k} type="button" onClick={() => setTab(x.k)} style={btnStyle(t, tab === x.k)}>{x.label}</button>
            ))}
          </nav>
          {tab === 'schedule' && <ScheduleTab d={d} t={t} girls={girls} school={school}/>}
          {tab === 'rooms' && <RoomsTab d={d} t={t} girls={girls} school={school}/>}
          {tab === 'invig' && <InvigilationTab d={d} t={t} girls={girls} school={school}/>}
          {tab === 'absences' && <AbsencesTab d={d} t={t} girls={girls} school={school}/>}
          {tab === 'forms' && <FormsTab d={d} t={t} girls={girls} school={school}/>}
          {tab === 'share' && <ShareTab d={d} t={t} girls={girls} school={school}/>}
        </>
      )}
    </>
  );
}
