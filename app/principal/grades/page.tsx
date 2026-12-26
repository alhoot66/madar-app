'use client';
import {useEffect, useMemo, useRef, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {fetchAll} from '../../../lib/fetch-all';
import {localDay, formatDay} from '../../../lib/dates';
import {currentYearTerm, gradeError, type Progress} from '../../../lib/grades';
import type {Theme} from '../../../lib/theme';
import {PrincipalShell, btnStyle, cardStyle, cellStyle, inputStyle, tableStyle} from '../../_components/PrincipalShell';
import {TermPicker} from '../../_components/grades/TermPicker';
import {GradeSheet} from '../../_components/grades/GradeSheet';
import {ClassReport} from '../../_components/grades/ClassReport';

// متابعة الإدارة للدرجات: تقدّم الرصد لكل فصل ومادة، وفتح كشف المادة، وكشف الفصل كاملًا.
export default function Page() {
  return <PrincipalShell title="الدرجات والكشوف">{({profile, theme, girls}) => <Grades theme={theme} girls={girls} school={profile.schools?.name}/>}</PrincipalShell>;
}

type Row = {classId: string; subjectId: string; teachers: string[]};

function Grades({theme: t, girls, school}: {theme: Theme; girls: boolean; school?: string | null}) {
  const [when, setWhen] = useState(currentYearTerm);
  const [classId, setClassId] = useState('');
  const [open, setOpen] = useState<{classId: string; subjectId: string} | 'class' | null>(null);
  const [classes, setClasses] = useState<{id: string; name: string}[]>([]);
  const [subjects, setSubjects] = useState<Map<string, string>>(new Map());
  const [assigned, setAssigned] = useState<Row[] | null>(null);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [error, setError] = useState('');
  // الوكيل الذي يدرّس مادة يرصد من هنا أيضًا: ننبهه قبل ترك درجات لم تُحفظ.
  const dirty = useRef(false);
  const leave = () => { const ok = !dirty.current || confirm('فيه درجات ما انحفظت. هل تخرج بدون حفظ؟'); if (ok) dirty.current = false; return ok; };

  useEffect(() => {
    (async () => {
      const db = supabase();
      const [c, s, p, a] = await Promise.all([
        db.from('classes').select('id,name').order('stage').order('name'),
        db.from('subjects').select('id,name'),
        db.from('profiles').select('user_id,full_name'),
        fetchAll<{teacher_id: string; class_id: string; subject_id: string}>((x, y) => db.from('teacher_assignments').select('teacher_id,class_id,subject_id').order('id').range(x, y)),
      ]);
      if (c.error || s.error) throw new Error((c.error ?? s.error)!.message);
      const who = new Map((p.data ?? []).map(x => [x.user_id as string, x.full_name as string]));
      const rows = new Map<string, Row>();
      for (const x of a) {
        const k = `${x.class_id}|${x.subject_id}`;
        const r = rows.get(k) ?? {classId: x.class_id, subjectId: x.subject_id, teachers: []};
        r.teachers.push(who.get(x.teacher_id) ?? ''); rows.set(k, r);
      }
      setClasses(c.data ?? []); setSubjects(new Map((s.data ?? []).map(x => [x.id as string, x.name as string]))); setAssigned([...rows.values()]);
    })().catch(() => setError('تعذر تحميل البيانات. حدّث الصفحة.'));
  }, []);

  useEffect(() => {
    if (open) return; // نحدّث التقدّم عند الرجوع إلى القائمة
    let on = true;
    supabase().rpc('grade_progress', {p_year: when.year, p_term: when.term}).then(({data, error}) => {
      if (!on) return;
      if (error) setError(gradeError(error.message, 'تعذر تحميل تقدّم الرصد.')); else { setError(''); setProgress((data ?? []) as Progress[]); }
    });
    return () => { on = false; };
  }, [when, open]);

  const rows = useMemo(() => {
    const byKey = new Map(progress.map(p => [`${p.class_id}|${p.subject_id}`, p]));
    const all: Row[] = [...(assigned ?? [])];
    const have = new Set(all.map(r => `${r.classId}|${r.subjectId}`));
    // مادة رُصدت ثم أُلغي إسنادها تبقى ظاهرة.
    for (const p of progress) if (!have.has(`${p.class_id}|${p.subject_id}`)) all.push({classId: p.class_id, subjectId: p.subject_id, teachers: []});
    const order = new Map(classes.map((c, i) => [c.id, i]));
    return all.filter(r => !classId || r.classId === classId)
      .sort((a, b) => (order.get(a.classId) ?? 0) - (order.get(b.classId) ?? 0) || (subjects.get(a.subjectId) ?? '').localeCompare(subjects.get(b.subjectId) ?? '', 'ar'))
      .map(r => ({...r, p: byKey.get(`${r.classId}|${r.subjectId}`)}));
  }, [assigned, progress, classes, subjects, classId]);

  const className = (id: string) => classes.find(c => c.id === id)?.name ?? '';
  const finished = rows.filter(r => r.p && r.p.scores > 0 && r.p.complete === r.p.students).length;
  const started = rows.filter(r => r.p && r.p.scores > 0).length;
  const num: React.CSSProperties = {...cellStyle, textAlign: 'center'};

  return <>
    <div className="no-print" style={{...cardStyle, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'end'}}>
      <TermPicker value={when} onChange={v => { if (leave()) setWhen(v); }}/>
      {!(open && open !== 'class') && <label>الفصل<br/><select value={classId} onChange={e => { setClassId(e.target.value); if (!e.target.value) setOpen(null); }} style={inputStyle}><option value="">كل الفصول</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      <span style={{flex: 1}}/>
      {!open && <button type="button" disabled={!classId} title={classId ? undefined : 'اختر الفصل أولًا'} onClick={() => setOpen('class')} style={{...btnStyle(t, true), opacity: classId ? 1 : .55}}>كشف الفصل بكل المواد</button>}
      {open && <button type="button" onClick={() => { if (leave()) setOpen(null); }} style={btnStyle(t)}>رجوع إلى المتابعة</button>}
    </div>
    {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
    {open === 'class' ? <ClassReport classId={classId} className={className(classId)} subjects={subjects} when={when} theme={t} girls={girls} school={school}/>
      : open ? <GradeSheet manager classId={open.classId} subjectId={open.subjectId} when={when} theme={t} girls={girls} school={school} onDirty={d => { dirty.current = d; }}/>
      : !assigned ? !error && <p>جارٍ التحميل...</p>
      : <section style={{...cardStyle, overflowX: 'auto'}}>
        <p style={{marginTop: 0, fontWeight: 700}}>اكتمل رصد {finished} من {rows.length}، وبدأ الرصد في {started}.</p>
        {rows.length === 0 ? <p>لا توجد مواد مسندة. أسند المواد من «توزيع الفصول والمواد» أولًا.</p> :
        <table style={tableStyle}>
          <thead><tr style={{background: t.soft}}><th style={cellStyle}>الفصل</th><th style={cellStyle}>المادة</th><th style={cellStyle}>{girls ? 'المعلمة' : 'المعلم'}</th><th style={num}>الرصد</th><th style={num}>المتوسط</th><th style={num}>آخر تحديث</th><th style={num}/></tr></thead>
          <tbody>{rows.map(({classId: c, subjectId: s, teachers, p}) => {
            const full = !!p && p.scores > 0 && p.complete === p.students;
            return <tr key={`${c}|${s}`}>
              <td style={cellStyle}>{className(c)}</td><td style={cellStyle}><b>{subjects.get(s)}</b></td><td style={cellStyle}>{teachers.join('، ') || '—'}</td>
              <td style={{...num, fontWeight: 700, color: full ? '#1f6b45' : p?.scores ? '#b26a00' : '#a12222'}}>{full ? 'اكتمل' : p?.scores ? `${p.complete} من ${p.students}` : 'لم يبدأ'}</td>
              <td style={num}>{p?.average != null ? `${p.average} من ${Number(p.max_total)}` : '—'}</td>
              <td style={num}>{p ? formatDay(localDay(p.updated_at)) : '—'}</td>
              <td style={num}>{p && <button type="button" onClick={() => setOpen({classId: c, subjectId: s})} style={btnStyle(t)}>عرض الكشف</button>}</td>
            </tr>;
          })}</tbody>
        </table>}
      </section>}
  </>;
}
