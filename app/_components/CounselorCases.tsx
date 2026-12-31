'use client';
import {useCallback, useEffect, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {fetchAll} from '../../lib/fetch-all';
import {formatDay, localDay} from '../../lib/dates';
import {DEGREE_COLOR, DEGREE_LABEL, needsCounselor, type Degree} from '../../lib/violations';
import type {Theme} from '../../lib/theme';
import {btnStyle, cardStyle, inputStyle} from './PrincipalShell';

type Violation = {id: string; student_id: string; degree: Degree; violation: string; day: string; occurrence: number; procedure: string | null; notes: string | null; notified: boolean};
type Case = {violation_id: string; note: string | null; closed_by: string | null; closed_at: string};
type Props = {
  theme: Theme; schoolId: string; girls: boolean; violations: Violation[];
  student: (id: string) => {name: string; className: string} | null; onOpen: (violationId: string) => void;
};

const problem = (m: string) => /could not find|does not exist|schema cache/i.test(m)
  ? 'إنهاء الحالات يحتاج تنفيذ ملف 072_violation_cases.sql في Supabase مرة واحدة.' : 'تعذر الحفظ أو التحميل. تأكد من الاتصال وحاول مرة أخرى.';

/** المخالفات التي تحيلها اللائحة للموجه الطلابي: المفتوحة أولًا، ثم المنتهية مع ملاحظة الموجه. */
export function CounselorCases({theme: t, schoolId, girls, violations, student, onOpen}: Props) {
  const [cases, setCases] = useState<Map<string, Case> | null>(null);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [view, setView] = useState<'open' | 'closed'>('open');
  const [closing, setClosing] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const db = supabase();
    try {
      const rows = await fetchAll<Case>((a, b) => db.from('violation_cases').select('violation_id,note,closed_by,closed_at').order('violation_id').range(a, b));
      setCases(new Map(rows.map(r => [r.violation_id, r]))); setError('');
    } catch (e) { setError(problem((e as Error).message)); }
  }, []);
  useEffect(() => {
    load();
    supabase().from('profiles').select('user_id,full_name').then(({data}) => setNames(new Map((data ?? []).map(x => [x.user_id as string, x.full_name as string]))));
  }, [load]);

  const all = violations.filter(v => needsCounselor(v.degree, v.occurrence) && student(v.student_id));
  const open = all.filter(v => !cases?.has(v.id));
  const closed = all.filter(v => cases?.has(v.id)).sort((a, b) => cases!.get(b.id)!.closed_at.localeCompare(cases!.get(a.id)!.closed_at));
  const rows = view === 'open' ? open : closed;

  async function close(v: Violation) {
    setBusy(true);
    const {error} = await supabase().from('violation_cases').insert({violation_id: v.id, school_id: schoolId, note: note.trim() || null});
    setBusy(false);
    // 23505: أنهاها شخص آخر قبل لحظات، فنعرض حالتها الحالية.
    if (error && error.code !== '23505') { setError(problem(error.message)); return; }
    setClosing(''); setNote(''); await load();
  }
  async function reopen(v: Violation) {
    if (!confirm('إعادة فتح الحالة؟ ستُحذف ملاحظة الإنهاء.')) return;
    setBusy(true);
    const {error} = await supabase().from('violation_cases').delete().eq('violation_id', v.id);
    setBusy(false);
    if (error) { setError(problem(error.message)); return; }
    await load();
  }

  return (
    <section style={cardStyle}>
      <h2 style={{margin: 0, fontSize: 20}}>{girls ? 'حالات الموجهة الطلابية' : 'حالات الموجه الطلابي'}</h2>
      <small style={{color: '#4a6072'}}>المخالفات التي تحيلها اللائحة {girls ? 'للموجهة الطلابية' : 'للموجه الطلابي'}. ملاحظة الإنهاء تراها الإدارة فقط، ولا تظهر للمعلمين.</small>
      <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', margin: '14px 0'}}>
        <button type="button" aria-pressed={view === 'open'} onClick={() => { setView('open'); setClosing(''); }} style={btnStyle(t, view === 'open')}>مفتوحة ({open.length})</button>
        <button type="button" aria-pressed={view === 'closed'} onClick={() => { setView('closed'); setClosing(''); }} style={btnStyle(t, view === 'closed')}>منتهية ({closed.length})</button>
      </div>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      {!cases && !error ? <p>جارٍ التحميل...</p> : rows.length === 0 ? <p style={{color: '#4a6072'}}>{view === 'open' ? 'لا توجد حالات مفتوحة.' : 'لا توجد حالات منتهية.'}</p> :
        <div style={{display: 'grid', gap: 10}}>{rows.map(v => {
          const s = student(v.student_id)!, c = cases?.get(v.id);
          return (
            <article key={v.id} style={{border: '1px solid #e3e9ef', borderInlineStart: `5px solid ${DEGREE_COLOR[v.degree]}`, borderRadius: 12, padding: 12, lineHeight: 1.8}}>
              <div style={{display: 'flex', gap: 10, justifyContent: 'space-between', flexWrap: 'wrap', alignItems: 'center'}}>
                <div><Link href={`/principal/student?id=${v.student_id}`} style={{color: t.primary, fontWeight: 700, fontSize: 17}}>{s.name}</Link> <span style={{color: '#4a6072'}}>{s.className}</span></div>
                <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
                  <button type="button" onClick={() => onOpen(v.id)} style={btnStyle(t)}>التفاصيل</button>
                  {c ? <button type="button" disabled={busy} onClick={() => reopen(v)} style={btnStyle(t)}>إعادة فتح</button>
                    : cases && closing !== v.id && <button type="button" onClick={() => { setClosing(v.id); setNote(''); }} style={btnStyle(t, true)}>إنهاء المعالجة</button>}
                </div>
              </div>
              <div><b style={{color: DEGREE_COLOR[v.degree]}}>{DEGREE_LABEL[v.degree]}</b>: {v.violation}</div>
              <small style={{color: '#4a6072'}}>{formatDay(v.day)} · المرة {v.occurrence} · {v.notified ? 'أُشعر ولي الأمر' : 'لم يُشعر ولي الأمر بعد'}</small>
              {v.notes && <div>ملاحظة المخالفة: {v.notes}</div>}
              {!c && v.procedure && <div style={{fontSize: 14}}><b>الإجراء:</b> {v.procedure}</div>}
              {c && <div style={{background: '#eef7f1', borderRadius: 10, padding: '8px 12px', marginTop: 8}}>
                <b>انتهت المعالجة</b> {formatDay(localDay(c.closed_at))}{c.closed_by && names.get(c.closed_by) ? ` · ${names.get(c.closed_by)}` : ''}{c.note && <div>{c.note}</div>}</div>}
              {closing === v.id && <div style={{background: '#f4f7f6', borderRadius: 10, padding: 12, marginTop: 8}}>
                <label>ماذا تم في الحالة؟ (اختياري)<br/><textarea autoFocus value={note} maxLength={500} rows={2} onChange={e => setNote(e.target.value)} style={{...inputStyle, width: '100%', boxSizing: 'border-box'}}/></label>
                <div style={{display: 'flex', gap: 8, marginTop: 8}}>
                  <button type="button" disabled={busy} onClick={() => close(v)} style={btnStyle(t, true)}>{busy ? 'جارٍ الحفظ...' : 'حفظ وإنهاء'}</button>
                  <button type="button" disabled={busy} onClick={() => setClosing('')} style={btnStyle(t)}>إلغاء</button>
                </div>
              </div>}
            </article>
          );
        })}</div>}
    </section>
  );
}
