'use client';
// حصص الانتظار: سجّل غياب المعلم، فتظهر حصصه في اليوم، ولكل حصة المعلمون المتفرغون مرتّبين بالأقل انتظارًا.
// تظهر في «جدول الحصص المدرسي» (تبويب «حصص الانتظار»)، وفي صفحة مستقلة للوكيل.
import {useCallback, useEffect, useMemo, useState} from 'react';
import {supabase} from '../../lib/supabase';
import {fetchAll} from '../../lib/fetch-all';
import {todayLocal, formatDay, monthEnd} from '../../lib/dates';
import {WEEKDAYS, schoolWeekday} from '../../lib/schedule';
import {activeStages, stageIndex, stagePeriods, useBell} from '../../lib/bell';
import type {Theme} from '../../lib/theme';
import {DailyCoverForm, LeaveCoverForm} from './CoverForms';
import {PrintHeader, Signatures, cardStyle, cellStyle, tableStyle, btnStyle, inputStyle} from './PrincipalShell';

type Member = {user_id: string; full_name: string; role: string; active: boolean};
type Row = {id: string; name: string; stage?: string | null};
type Slot = {teacher_id: string; class_id: string; subject_id: string | null; period: number};
type Absence = {id: string; teacher_id: string; reason: string | null};
type Cover = {id: string; period: number; class_id: string; absent_teacher_id: string; cover_teacher_id: string; subject_id: string | null};

export function CoverLessons({theme: t, girls, schoolId, school}: {theme: Theme; girls: boolean; schoolId: string; school?: string | null}) {
  const [day, setDay] = useState(todayLocal());
  const bell = useBell();
  const [teachers, setTeachers] = useState<Member[]>([]);
  const [classes, setClasses] = useState<Row[]>([]);
  const [subjects, setSubjects] = useState<Row[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [covers, setCovers] = useState<Cover[]>([]);
  const [monthCount, setMonthCount] = useState<Map<string, number>>(new Map());
  const [addId, setAddId] = useState('');
  const [pick, setPick] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<{kind: 'daily' | 'leave'; teacherId: string} | null>(null);
  const [leaveId, setLeaveId] = useState('');
  const [eduOffice, setEduOffice] = useState<string | null>(null);
  useEffect(() => {
    supabase().from('schools').select('edu_office').eq('id', schoolId).maybeSingle()
      .then(({data}) => setEduOffice((data as {edu_office?: string | null} | null)?.edu_office ?? null));
  }, [schoolId]);

  const [y, m, d] = day.split('-').map(Number);
  const wd = schoolWeekday(new Date(y, m - 1, d));
  const T = girls ? 'المعلمة' : 'المعلم';

  const load = useCallback(async () => {
    setError('');
    const db = supabase();
    try {
      const monthFrom = `${day.slice(0, 7)}-01`;
      const [mem, c, s, tt, ab, cv, mc] = await Promise.all([
        fetchAll<Member>((f, e) => db.from('profiles').select('user_id,full_name,role,active').order('full_name').range(f, e)),
        fetchAll<Row>((f, e) => db.from('classes').select('id,name,stage').order('name').range(f, e)),
        fetchAll<Row>((f, e) => db.from('subjects').select('id,name').order('name').range(f, e)),
        wd === null ? Promise.resolve([] as Slot[]) : fetchAll<Slot>((f, e) => db.from('timetable').select('teacher_id,class_id,subject_id,period').eq('weekday', wd).order('period').range(f, e)),
        fetchAll<Absence>((f, e) => db.from('teacher_absences').select('id,teacher_id,reason').eq('day', day).order('id').range(f, e)),
        fetchAll<Cover>((f, e) => db.from('cover_lessons').select('id,period,class_id,absent_teacher_id,cover_teacher_id,subject_id').eq('day', day).order('period').range(f, e)),
        fetchAll<{cover_teacher_id: string}>((f, e) => db.from('cover_lessons').select('cover_teacher_id').gte('day', monthFrom).lte('day', monthEnd(day.slice(0, 7))).order('id').range(f, e)),
      ]);
      setTeachers(mem.filter(x => x.role === 'teacher' && x.active));
      setClasses(c); setSubjects(s); setSlots(tt); setAbsences(ab); setCovers(cv);
      const n = new Map<string, number>();
      for (const r of mc) n.set(r.cover_teacher_id, (n.get(r.cover_teacher_id) ?? 0) + 1);
      setMonthCount(n);
    } catch {
      setError('تعذر التحميل. تأكد من تنفيذ ملفي 024_school_timetable.sql و 025_cover_lessons.sql في Supabase.');
    }
  }, [day, wd]);
  useEffect(() => { load(); }, [load]);

  const teacherName = useMemo(() => new Map(teachers.map(x => [x.user_id, x.full_name])), [teachers]);
  const className = useMemo(() => new Map(classes.map(x => [x.id, x.name])), [classes]);
  const subjectName = useMemo(() => new Map(subjects.map(x => [x.id, x.name])), [subjects]);
  const absentIds = useMemo(() => new Set(absences.map(a => a.teacher_id)), [absences]);

  // المعلمون المتفرغون في حصة: غير غائبين، وليس لهم حصة في الجدول، ولا انتظار في الوقت نفسه.
  // الترتيب: الأقل انتظارًا هذا الشهر، ثم الأقل حصصًا اليوم.
  const todayLoad = useCallback((id: string) => slots.filter(s => s.teacher_id === id).length + covers.filter(c => c.cover_teacher_id === id).length, [slots, covers]);
  const freeAt = useCallback((period: number, extraBusy: Set<string> = new Set()) =>
    teachers
      .filter(x => !absentIds.has(x.user_id) && !extraBusy.has(x.user_id)
        && !slots.some(s => s.teacher_id === x.user_id && s.period === period)
        && !covers.some(c => c.cover_teacher_id === x.user_id && c.period === period))
      .sort((a, b) => (monthCount.get(a.user_id) ?? 0) - (monthCount.get(b.user_id) ?? 0) || todayLoad(a.user_id) - todayLoad(b.user_id)),
  [teachers, absentIds, slots, covers, monthCount, todayLoad]);

  const needed = useMemo(() => slots
    .filter(s => absentIds.has(s.teacher_id))
    .map(s => ({...s, cover: covers.find(c => c.class_id === s.class_id && c.period === s.period)}))
    .sort((a, b) => a.period - b.period), [slots, absentIds, covers]);

  async function addAbsence() {
    if (!addId) return;
    setBusy(true); setError('');
    const {error} = await supabase().from('teacher_absences').insert({school_id: schoolId, teacher_id: addId, day});
    setBusy(false);
    if (error) setError(`تعذر تسجيل الغياب: ${error.message}`); else { setAddId(''); load(); }
  }

  async function removeAbsence(a: Absence) {
    setBusy(true); setError('');
    const db = supabase();
    const c = await db.from('cover_lessons').delete().eq('day', day).eq('absent_teacher_id', a.teacher_id);
    const r = c.error ? c : await db.from('teacher_absences').delete().eq('id', a.id);
    setBusy(false);
    if (r.error) setError('تعذر إلغاء الغياب'); else load();
  }

  async function assign(s: Slot, coverId: string) {
    if (!coverId) { setError(`اختر ${T} أولًا`); return; }
    setBusy(true); setError('');
    const {error} = await supabase().from('cover_lessons').insert({school_id: schoolId, day, period: s.period, class_id: s.class_id, absent_teacher_id: s.teacher_id, cover_teacher_id: coverId, subject_id: s.subject_id});
    setBusy(false);
    if (error) setError(`تعذر الإسناد: ${error.message}`); else load();
  }

  async function unassign(c: Cover) {
    setBusy(true);
    const {error} = await supabase().from('cover_lessons').delete().eq('id', c.id);
    setBusy(false);
    if (error) setError('تعذر إلغاء الإسناد'); else load();
  }

  // توزيع تلقائي عادل: لكل حصة غير مسندة، الأقل انتظارًا (مع احتساب ما وُزّع الآن).
  async function autoAssign() {
    const open = needed.filter(n => !n.cover);
    if (open.length === 0) return;
    const count = new Map(monthCount);
    const busyAt = new Map<number, Set<string>>();
    const rows: Record<string, unknown>[] = [];
    for (const n of open) {
      const taken = busyAt.get(n.period) ?? new Set<string>();
      const free = freeAt(n.period, taken).sort((a, b) => (count.get(a.user_id) ?? 0) - (count.get(b.user_id) ?? 0));
      const who = free[0];
      if (!who) continue;
      taken.add(who.user_id); busyAt.set(n.period, taken);
      count.set(who.user_id, (count.get(who.user_id) ?? 0) + 1);
      rows.push({school_id: schoolId, day, period: n.period, class_id: n.class_id, absent_teacher_id: n.teacher_id, cover_teacher_id: who.user_id, subject_id: n.subject_id});
    }
    if (rows.length === 0) { setError('لا يوجد متفرغون للحصص المتبقية'); return; }
    setBusy(true); setError('');
    const {error} = await supabase().from('cover_lessons').insert(rows);
    setBusy(false);
    if (error) setError(`تعذر التوزيع: ${error.message}`);
    load();
  }

  // وقت الحصة حسب مرحلة الفصل في «الجرس المدرسي»
  const time = (p: number, classId: string) => {
    const st = activeStages(bell.settings);
    return stagePeriods(st[stageIndex(st, classes.find(c => c.id === classId)?.stage)]).find(x => x.n === p)?.start ?? '';
  };
  const openCount = needed.filter(n => !n.cover).length;

  if (form && wd !== null) {
    const id = form.teacherId;
    const rows = slots.filter(x => x.teacher_id === id).sort((a, b) => a.period - b.period).map(x => {
      const c = covers.find(c => c.class_id === x.class_id && c.period === x.period && c.absent_teacher_id === id);
      return {period: x.period, className: className.get(x.class_id) ?? '', cover: c ? teacherName.get(c.cover_teacher_id) : undefined};
    });
    const props = {teacher: teacherName.get(id) ?? '', weekday: WEEKDAYS[wd], day, rows, periods: Math.max(7, ...rows.map(r => r.period)), school, eduOffice, girls};
    return (
      <section style={cardStyle}>
        <div className="no-print" style={{display: 'flex', gap: 8, marginBottom: 12}}>
          <button type="button" onClick={() => setForm(null)} style={btnStyle(t)}>رجوع</button>
          <button type="button" onClick={() => window.print()} style={btnStyle(t, true)}>طباعة</button>
        </div>
        {form.kind === 'daily'
          ? <DailyCoverForm {...props} reason={absences.find(a => a.teacher_id === id)?.reason}/>
          : <LeaveCoverForm {...props}/>}
      </section>
    );
  }

  return (
    <>
      <PrintHeader school={school} title="حصص الانتظار" subtitle={formatDay(day)}/>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}

      <section className="no-print" style={cardStyle}>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center'}}>
          <label>اليوم: <input type="date" value={day} onChange={e => e.target.value && setDay(e.target.value)} style={inputStyle}/></label>
          <b>{wd === null ? 'ليس يوم دراسة' : WEEKDAYS[wd]}</b>
        </div>
      </section>

      <section className="no-print" style={cardStyle}>
        <b>{girls ? 'المعلمات الغائبات' : 'المعلمون الغائبون'}</b>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, margin: '10px 0'}}>
          {absences.length === 0 && <small style={{color: '#4a6072'}}>لا يوجد غياب مسجّل لهذا اليوم.</small>}
          {absences.map(a => (
            <span key={a.id} style={{display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 999, background: t.soft}}>
              {teacherName.get(a.teacher_id) ?? '؟'}
              {wd !== null && <button type="button" onClick={() => setForm({kind: 'daily', teacherId: a.teacher_id})} style={{border: 0, background: 'none', color: t.primary, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline'}}>طباعة جدول الانتظار</button>}
              <button type="button" disabled={busy} aria-label="إلغاء الغياب" onClick={() => removeAbsence(a)} style={{border: 0, background: 'none', color: '#a12222', fontSize: 16, cursor: 'pointer'}}>×</button>
            </span>
          ))}
        </div>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8}}>
          <select aria-label={`${T} الغائب`} value={addId} onChange={e => setAddId(e.target.value)} style={{...inputStyle, flex: 1, minWidth: 180}}>
            <option value="">اختر {T}</option>
            {teachers.filter(x => !absentIds.has(x.user_id)).map(x => <option key={x.user_id} value={x.user_id}>{x.full_name}</option>)}
          </select>
          <button type="button" disabled={busy || !addId} onClick={addAbsence} style={btnStyle(t, true)}>تسجيل غياب</button>
        </div>
      </section>

      {absences.length > 0 && wd !== null && (
        <section style={cardStyle}>
          <div className="no-print" style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10}}>
            <b>حصص الانتظار ({needed.length - openCount} من {needed.length} مسندة)</b>
            <div style={{display: 'flex', gap: 8}}>
              {openCount > 0 && <button type="button" disabled={busy} onClick={autoAssign} style={btnStyle(t, true)}>وزّع تلقائيًا بعدالة</button>}
              <button type="button" onClick={() => window.print()} style={btnStyle(t)}>طباعة</button>
            </div>
          </div>
          {needed.length === 0 && <p style={{margin: 0, color: '#4a6072'}}>لا توجد حصص في الجدول المعتمد للغائبين في هذا اليوم.</p>}
          {needed.length > 0 && (
            <div style={{overflowX: 'auto'}}>
              <table style={tableStyle}>
                <thead><tr>
                  <th style={cellStyle}>الحصة</th><th style={cellStyle}>الفصل</th><th style={cellStyle}>المادة</th>
                  <th style={cellStyle}>{T} الغائب</th><th style={cellStyle}>{girls ? 'معلمة الانتظار' : 'معلم الانتظار'}</th>
                </tr></thead>
                <tbody>
                  {needed.map(n => {
                    const k = `${n.teacher_id}|${n.period}`;
                    const free = n.cover ? [] : freeAt(n.period);
                    return (
                      <tr key={k}>
                        <td style={cellStyle}><b>{n.period}</b> <small>{time(n.period, n.class_id)}</small></td>
                        <td style={cellStyle}>{className.get(n.class_id)}</td>
                        <td style={cellStyle}>{n.subject_id ? subjectName.get(n.subject_id) : ''}</td>
                        <td style={cellStyle}>{teacherName.get(n.teacher_id)}</td>
                        <td style={cellStyle}>
                          {n.cover ? (
                            <span style={{display: 'inline-flex', gap: 8, alignItems: 'center'}}>
                              <b>{teacherName.get(n.cover.cover_teacher_id) ?? '؟'}</b>
                              <button type="button" className="no-print" disabled={busy} onClick={() => unassign(n.cover!)} style={{border: 0, background: 'none', color: '#a12222', cursor: 'pointer', fontFamily: 'inherit'}}>إلغاء</button>
                            </span>
                          ) : free.length === 0 ? <small style={{color: '#a12222'}}>لا يوجد متفرغ</small> : (
                            <div className="no-print" style={{display: 'flex', gap: 6, flexWrap: 'wrap'}}>
                              <select aria-label={`انتظار الحصة ${n.period}`} value={pick[k] ?? free[0].user_id} onChange={e => setPick(p => ({...p, [k]: e.target.value}))} style={{...inputStyle, minWidth: 200}}>
                                {free.map(x => <option key={x.user_id} value={x.user_id}>{x.full_name} — انتظار الشهر: {monthCount.get(x.user_id) ?? 0}، حصص اليوم: {todayLoad(x.user_id)}</option>)}
                              </select>
                              <button type="button" disabled={busy} onClick={() => assign(n, pick[k] ?? free[0].user_id)} style={btnStyle(t, true)}>إسناد</button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Signatures girls={girls} who={['deputy', 'admin']}/>
        </section>
      )}

      {wd !== null && teachers.length > 0 && (
        <section className="no-print" style={cardStyle}>
          <b>استمارة تأمين حصص</b> <small style={{color: '#4a6072'}}>({T} الذي يخرج قبل نهاية الدوام: تُطبع بحصصه في هذا اليوم)</small>
          <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10}}>
            <select aria-label={T} value={leaveId} onChange={e => setLeaveId(e.target.value)} style={{...inputStyle, flex: 1, minWidth: 180}}>
              <option value="">اختر {T}</option>
              {teachers.map(x => <option key={x.user_id} value={x.user_id}>{x.full_name}</option>)}
            </select>
            <button type="button" disabled={!leaveId} onClick={() => setForm({kind: 'leave', teacherId: leaveId})} style={btnStyle(t, true)}>طباعة الاستمارة</button>
          </div>
        </section>
      )}

      {teachers.length > 0 && (
        <section className="no-print" style={cardStyle}>
          <b>عدد حصص الانتظار هذا الشهر</b>
          <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10}}>
            {[...teachers].sort((a, b) => (monthCount.get(b.user_id) ?? 0) - (monthCount.get(a.user_id) ?? 0)).map(x => (
              <span key={x.user_id} style={{padding: '6px 10px', borderRadius: 999, background: t.soft, fontSize: 14}}>{x.full_name}: <b>{monthCount.get(x.user_id) ?? 0}</b></span>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
