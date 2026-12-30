'use client';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {flushSync} from 'react-dom';
import {supabase} from '../../../lib/supabase';
import {fetchAll} from '../../../lib/fetch-all';
import {currentUserId} from '../../../lib/session';
import {downloadXlsx} from '../../../lib/xlsx';
import {defaultItems, gradeError, loadMyPairs, parseScore, sumMax, termLabel, totalOf, type GradeItem} from '../../../lib/grades';
import type {Theme} from '../../../lib/theme';
import {PrintHeader, Signatures, btnStyle, cardStyle, cellStyle, tableStyle} from '../PrincipalShell';
import {ItemsEditor} from './ItemsEditor';
import type {YearTerm} from './TermPicker';

type Student = {id: string; full_name: string};
type Cells = Record<string, Record<string, string>>; // [طالب][بند] = المكتوب
type Props = {
  classId: string; subjectId: string; when: YearTerm; theme: Theme; girls: boolean; school?: string | null;
  /** المعلم لا يفتح إلا مواده، والإدارة تقرأ الكل. */
  manager?: boolean;
  onDirty?: (dirty: boolean) => void;
};

/**
 * الكشف في ورقة A4 واحدة: ارتفاع الصف بحسب عدد الطلاب (حتى 45 تقريبًا، وما زاد يكمل في ورقة ثانية بخط مقروء).
 * المساحة محسوبة بهامش احتياط، لأن سفاري في الآيباد يطبع أكبر قليلًا من كروم.
 */
function onePage(count: number): string {
  const row = Math.min(26, Math.max(14, Math.floor(630 / Math.max(count, 1))));
  const font = Math.min(12, Math.max(9.5, row * .6));
  return `@media print{
@page{size:A4 portrait;margin:10mm}
.grade-print{margin:0!important;padding:0!important}
.grade-print .grade-scroll{padding:0 1px}
.grade-print h2{font-size:16px!important;margin:2px 0!important}
.grade-print h3{font-size:14px!important;margin:2px 0!important}
.grade-print table{font-size:${font}px!important}
.grade-print th{padding:2px 4px!important;min-width:0!important;line-height:1.25!important}
.grade-print td{height:${row}px;box-sizing:border-box;padding:0 5px!important;min-width:0!important;line-height:1.15!important}
.grade-print td:nth-child(2){white-space:nowrap}
.grade-print>.print-only:last-child{margin-top:14px!important;font-size:12px;break-inside:avoid}
}`;
}

/** كشف درجات فصل في مادة. يعدّله معلم المادة، وتعرضه الإدارة للقراءة والطباعة. */
export function GradeSheet({classId, subjectId, when, theme: t, girls, school, manager, onDirty}: Props) {
  const {year, term} = when;
  const [names, setNames] = useState({cls: '', subject: '', teacher: ''});
  const [students, setStudents] = useState<Student[]>([]);
  const [items, setItems] = useState<GradeItem[] | null>(null);
  const [saved, setSaved] = useState<Cells>({});
  const [cells, setCells] = useState<Cells>({});
  const [canEdit, setCanEdit] = useState(false);
  const [others, setOthers] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [busy, setBusy] = useState(false);
  const [blank, setBlank] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const run = useRef(0);
  const word = girls ? 'الطالبة' : 'الطالب';

  const load = useCallback(async () => {
    const mine = ++run.current;
    setState('loading'); setError(''); setMsg(''); setEditing(false);
    try {
      const db = supabase();
      const userId = await currentUserId(db) ?? '';
      const [c, s, st, sheet, pairs, asg] = await Promise.all([
        db.from('classes').select('name').eq('id', classId).maybeSingle(),
        db.from('subjects').select('name').eq('id', subjectId).maybeSingle(),
        db.from('students').select('id,full_name').eq('class_id', classId).order('full_name'),
        db.from('grade_sheets').select('items').eq('class_id', classId).eq('subject_id', subjectId).eq('school_year', year).eq('term', term).maybeSingle(),
        loadMyPairs(db, userId),
        db.from('teacher_assignments').select('teacher_id').eq('class_id', classId).eq('subject_id', subjectId),
      ]);
      const bad = c.error ?? s.error ?? st.error ?? sheet.error;
      if (bad) throw new Error(bad.message);
      if (!c.data || !s.data) throw new Error('هذا الفصل ليس من فصولك');
      const list = (st.data ?? []) as Student[];
      const editable = pairs.some(p => p.classId === classId && p.subjectId === subjectId);
      if (!editable && !manager) throw new Error('هذه المادة في هذا الفصل ليست مسندة إليك');
      const teacherIds = [...new Set((asg.data ?? []).map(a => a.teacher_id as string))];
      const [grades, teachers] = await Promise.all([
        list.length ? fetchAll<{student_id: string; item: string; score: number}>((a, b) => db.from('grade_scores').select('student_id,item,score')
          .eq('subject_id', subjectId).eq('school_year', year).eq('term', term).in('student_id', list.map(x => x.id)).order('id').range(a, b)) : [],
        teacherIds.length ? db.from('profiles').select('full_name').in('user_id', teacherIds) : null,
      ]);
      if (mine !== run.current) return;
      const next: Cells = {};
      for (const g of grades) (next[g.student_id] ??= {})[g.item] = String(Number(g.score));
      setNames({cls: c.data.name, subject: s.data.name, teacher: (teachers?.data ?? []).map(x => x.full_name).join('، ')});
      setStudents(list); setSaved(next); setCells(next); setCanEdit(editable);
      setItems((sheet.data?.items as GradeItem[] | undefined) ?? null);
      setOthers(pairs.filter(p => p.subjectId === subjectId && p.classId !== classId).map(p => p.classId));
      setState('ready');
    } catch (e) {
      if (mine !== run.current) return;
      setError(gradeError((e as Error).message, 'تعذر تحميل الكشف. حاول مرة أخرى.')); setState('failed');
    }
  }, [classId, subjectId, year, term, manager]);
  useEffect(() => { load(); }, [load]);

  // الخلايا التي تغيّرت عن المحفوظ، والخلايا الخاطئة.
  const {changes, wrong} = useMemo(() => {
    const changes: {student: string; item: string; score: number | null}[] = [];
    let wrong = 0;
    for (const s of students) for (const it of items ?? []) {
      const raw = cells[s.id]?.[it.key] ?? '';
      const v = parseScore(raw);
      if (v != null && (Number.isNaN(v) || v > it.max)) { wrong++; continue; }
      if (v !== parseScore(saved[s.id]?.[it.key] ?? '')) changes.push({student: s.id, item: it.key, score: v});
    }
    return {changes, wrong};
  }, [students, items, cells, saved]);
  const dirty = changes.length > 0 || wrong > 0;
  useEffect(() => { onDirty?.(dirty); }, [dirty, onDirty]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const setCell = (sid: string, key: string, v: string) => { setMsg(''); setCells(c => ({...c, [sid]: {...c[sid], [key]: v}})); };

  async function save() {
    if (busy || wrong || !changes.length) return;
    setBusy(true); setError(''); setMsg('');
    const sent = cells;
    const {error} = await supabase().rpc('save_grades', {p_class_id: classId, p_subject_id: subjectId, p_year: year, p_term: term, p_rows: changes});
    setBusy(false);
    if (error) { setError(gradeError(error.message, 'تعذر حفظ الدرجات. حاول مرة أخرى.')); return; }
    setSaved(sent); setMsg('تم حفظ الدرجات');
  }

  async function saveItems(next: GradeItem[], toOthers: boolean) {
    setBusy(true); setError(''); setMsg('');
    const db = supabase();
    const send = (cls: string, drop: boolean) => db.rpc('save_grade_sheet', {p_class_id: cls, p_subject_id: subjectId, p_year: year, p_term: term, p_items: next, p_drop_scores: drop});
    let {error} = await send(classId, false);
    if (error?.code === 'MD001') {
      if (!confirm('حذفت بندًا فيه درجات مرصودة. إذا أكملت ستُمسح درجات هذا البند. هل تكمل؟')) { setBusy(false); return; }
      ({error} = await send(classId, true));
    }
    if (error) { setBusy(false); setError(gradeError(error.message, 'تعذر حفظ التوزيع. حاول مرة أخرى.')); return; }
    // الفصول الأخرى: لا نمسح فيها درجات أبدًا، ونذكر عدد ما لم يتغيّر.
    let failed = 0;
    if (toOthers) for (const cls of others) if ((await send(cls, false)).error) failed++;
    setBusy(false); setItems(next); setEditing(false);
    // ما كُتب ولم يُحفظ يبقى، ودرجات البنود المحذوفة تختفي.
    const keep = new Set(next.map(i => i.key));
    const prune = (c: Cells): Cells => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).filter(([i]) => keep.has(i)))]));
    setSaved(prune); setCells(prune);
    if (failed) setError(`حُفظ توزيع هذا الفصل، لكن ${failed} من فصولك الأخرى فيها درجات لا تناسب التوزيع الجديد فبقيت كما هي.`);
    else setMsg(toOthers ? 'تم حفظ التوزيع لكل فصولك في هذه المادة' : 'تم حفظ التوزيع. يمكنك الآن رصد الدرجات');
  }

  function fillFull(it: GradeItem) {
    const empty = students.filter(s => !(cells[s.id]?.[it.key] ?? '').trim());
    if (!empty.length) { setMsg(`كل خانات «${it.name}» معبأة`); return; }
    if (!confirm(`كتابة ${it.max} في «${it.name}» لمن خانته فارغة (${empty.length})؟`)) return;
    setMsg('');
    setCells(c => { const n = {...c}; for (const s of empty) n[s.id] = {...n[s.id], [it.key]: String(it.max)}; return n; });
  }

  // Enter والأسهم تنقل إلى الطالب التالي في البند نفسه.
  function move(e: React.KeyboardEvent, row: number, col: number) {
    const d = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const el = document.getElementById(`g-${row + d}-${col}`) as HTMLInputElement | null;
    el?.focus(); el?.select();
  }

  function printSheet(empty: boolean) {
    // نرسم الكشف ثم نطبع داخل ضغطة المعلم نفسها: سفاري يوقف الطباعة المؤجلة ويطلب السماح بها.
    flushSync(() => setBlank(empty));
    window.print();
    // print() في الآيباد لا تنتظر إغلاق نافذة الطباعة، فيبقى الكشف فارغًا للطباعة حتى أول لمسة بعدها (الشاشة لا تتغير).
    if (empty) {
      const back = () => { removeEventListener('pointerdown', back, true); removeEventListener('keydown', back, true); setBlank(false); };
      addEventListener('pointerdown', back, true); addEventListener('keydown', back, true);
    }
  }

  if (state === 'loading') return <p>جارٍ التحميل...</p>;
  if (state === 'failed') return <div style={cardStyle}><p role="alert" style={{color: '#a12222', marginTop: 0}}>{error}</p><button type="button" onClick={load} style={btnStyle(t)}>حاول مرة أخرى</button></div>;

  const shown = items ?? [];
  const max = sumMax(shown);
  const nums = (sid: string) => Object.fromEntries(shown.map(i => [i.key, parseScore(cells[sid]?.[i.key] ?? '')]));
  const totals = students.map(s => totalOf(shown, nums(s.id)));
  const done = totals.filter(x => x.complete);
  const average = done.length ? Math.round(done.reduce((n, x) => n + x.sum, 0) / done.length * 10) / 10 : null;
  const title = `كشف درجات ${names.subject} — ${names.cls}`;
  const sub = `${termLabel(term)} ${year}هـ`;

  const excel = () => downloadXlsx(`درجات-${names.subject}-${names.cls}-${year}-${term}.xlsx`.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' '), [
    [school ?? ''], [title], [names.teacher ? `${sub} — ${girls ? 'المعلمة' : 'المعلم'}: ${names.teacher}` : sub], [],
    ['م', `اسم ${word}`, ...shown.map(i => `${i.name} (${i.max})`), `المجموع (${max})`],
    ...students.map((s, i) => { const n = nums(s.id); return [i + 1, s.full_name, ...shown.map(it => n[it.key] ?? ''), totals[i].count ? totals[i].sum : '']; }),
  ], 'الدرجات', [6, 38, ...shown.map(() => 20), 14]);

  const num: React.CSSProperties = {...cellStyle, textAlign: 'center', verticalAlign: 'middle'};
  const pin: React.CSSProperties = {position: 'sticky', insetInlineStart: 0, background: 'white', zIndex: 1, minWidth: 130};

  return <>
    {error && <p role="alert" className="no-print" style={{color: '#a12222'}}>{error}</p>}
    {!items && !canEdit && <p style={cardStyle}>لم يضع {girls ? 'معلمة' : 'معلم'} المادة توزيع الدرجات لهذا الفصل الدراسي بعد.</p>}
    {canEdit && (!items || editing) && <ItemsEditor key={`${year}-${term}`} theme={t} items={items ?? defaultItems(names.subject)} busy={busy} canCancel={!!items} others={others.length} onSave={saveItems} onCancel={() => setEditing(false)}/>}

    {items && !editing && <section className="grade-print" style={{...cardStyle, padding: 12}}>
      <style>{onePage(students.length)}</style>
      <PrintHeader school={school} title={title} subtitle={sub}/>
      <div className="no-print" style={{display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10}}>
        <div style={{flex: 1, minWidth: 180}}><b style={{fontSize: 18}}>{names.subject} — {names.cls}</b><br/>
          <small style={{color: '#4a6072'}}>{names.teacher && `${names.teacher} · `}اكتمل {done.length} من {students.length}{average != null && ` · متوسط الفصل ${average} من ${max}`}</small></div>
        {canEdit && <button type="button" onClick={() => setEditing(true)} style={btnStyle(t)}>تعديل التوزيع</button>}
        <button type="button" onClick={() => printSheet(false)} style={btnStyle(t)}>طباعة الكشف</button>
        <button type="button" onClick={() => printSheet(true)} style={btnStyle(t)}>طباعة كشف فارغ</button>
        <button type="button" onClick={excel} style={btnStyle(t)}>تنزيل Excel</button>
      </div>
      {students.length === 0 ? <p>لا يوجد {girls ? 'طالبات' : 'طلاب'} في هذا الفصل.</p> : <div className="grade-scroll" style={{overflowX: 'auto'}}>
        <style>{'@media print{.grade-scroll{overflow:visible!important}.grade-scroll th,.grade-scroll td{position:static!important}tr{break-inside:avoid}thead{display:table-header-group}section{break-inside:auto!important}}'}</style>
        <table style={tableStyle}>
          <thead><tr style={{background: t.soft}}>
            <th style={num}>م</th><th style={{...cellStyle, ...pin, background: t.soft}}>اسم {word}</th>
            {shown.map(it => <th key={it.key} style={{...num, minWidth: 74}}>{it.name}<br/><small style={{fontWeight: 400}}>من {it.max}</small>
              {canEdit && <button type="button" className="no-print" onClick={() => fillFull(it)} title="كتابة الدرجة الكاملة للخانات الفارغة" style={{display: 'block', margin: '4px auto 0', padding: '4px 8px', fontSize: 12, borderRadius: 8, border: `1px solid ${t.accent}`, background: 'white', color: t.primary, fontFamily: 'inherit', cursor: 'pointer'}}>كاملة للكل</button>}</th>)}
            <th style={num}>المجموع<br/><small style={{fontWeight: 400}}>من {max}</small></th>
          </tr></thead>
          <tbody>{students.map((s, r) => <tr key={s.id}>
            <td style={num}>{r + 1}</td><td style={{...cellStyle, ...pin, verticalAlign: 'middle'}}>{s.full_name}</td>
            {shown.map((it, c) => {
              const raw = cells[s.id]?.[it.key] ?? '';
              const v = parseScore(raw);
              const bad = v != null && (Number.isNaN(v) || v > it.max);
              return <td key={it.key} style={num}>
                {canEdit && <input id={`g-${r}-${c}`} className="no-print" aria-label={`${it.name}: ${s.full_name}`} aria-invalid={bad} title={bad ? `الدرجة من 0 إلى ${it.max}` : undefined}
                  value={raw} inputMode="decimal" autoComplete="off" maxLength={6} onChange={e => setCell(s.id, it.key, e.target.value)} onKeyDown={e => move(e, r, c)} onFocus={e => e.target.select()}
                  style={{width: 56, minHeight: 40, boxSizing: 'border-box', textAlign: 'center', borderRadius: 8, border: `1.5px solid ${bad ? '#a12222' : '#b9cbd8'}`, background: bad ? '#fdecec' : 'white', color: bad ? '#a12222' : undefined, fontFamily: 'inherit', fontSize: 16}}/>}
                <span className={canEdit ? 'print-only' : undefined}>{blank ? '' : v != null && !Number.isNaN(v) ? v : canEdit ? '' : '—'}</span>
              </td>;
            })}
            <td style={{...num, fontWeight: 700, color: totals[r].complete ? t.primary : '#8a99a8'}}>{totals[r].count > 0 && <span className={blank ? 'no-print' : undefined}>{totals[r].sum}</span>}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      <Signatures girls={girls} teacherName={names.teacher} deputy/>
    </section>}

    {items && !editing && canEdit && students.length > 0 && <div className="no-print" style={{position: 'sticky', bottom: 0, zIndex: 2, marginTop: 12, padding: 12, background: 'white', borderRadius: 16, boxShadow: '0 -4px 14px rgba(12,36,33,0.10)', display: 'flex', gap: 12, alignItems: 'center'}}>
      <span role="status" style={{flex: 1, color: wrong ? '#a12222' : '#4a6072', fontWeight: 700}}>{wrong ? `${wrong} خانة باللون الأحمر فيها درجة غير صحيحة` : msg || (changes.length ? `${changes.length} درجة لم تُحفظ بعد` : 'كل الدرجات محفوظة')}</span>
      <button type="button" onClick={save} disabled={busy || !!wrong || !changes.length} style={{...btnStyle(t, true), minHeight: 48, padding: '0 26px', opacity: busy || wrong || !changes.length ? .55 : 1}}>{busy ? 'جارٍ الحفظ' : 'حفظ الدرجات'}</button>
    </div>}
  </>;
}
