'use client';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';
import {appHome, isManager} from '../../lib/roles';
import {currentUserId} from '../../lib/session';
import {loadVisibleClasses, type VisibleClass} from '../../lib/my-classes';
import {fetchTeacherTimetable} from '../../lib/timetable-live';
import {activeStages, normalizeBell, stageIndex, stagePeriods, toMin} from '../../lib/bell';
import {riyadhClock} from '../../lib/riyadh';
import {isOffline} from '../../lib/offline';
import {
  cacheRoom, fitSeats, flushRoom, loadRoom, localRead, localWrite, newId, pendingRoom, pointKey, push, readRoom, rollDay, shortNames,
  type Note, type Room, type Seats, type Student,
} from '../../lib/classroom';
import {ClassBehavior} from '../_components/ClassBehavior';
import {SeatsTool} from './SeatsTool';
import {PointsTool} from './PointsTool';
import {PickerTool} from './PickerTool';
import {Celebration, type Cheer} from './Celebration';
import {CheerTool, firstPraise, soundOn} from './CheerTool';
import {BookTool} from './BookTool';
import {BoardTool} from './BoardTool';
import {AskTool} from './AskTool';
import {clock, TimerTool, useLessonTimer} from './TimerTool';
import {GroupsTool} from './GroupsTool';
import {NotesTool, StudentSheet} from './NotesTool';
import {TextbooksTool} from './TextbooksTool';
import {card, lightBtn, MUTED, type Tools} from './ui';
import {HomeLink} from '../_components/HomeLink';
import {stageKey} from '../../lib/violations';

const TABS = [
  {id: 'seats', icon: '🪑', label: 'المقاعد'},
  {id: 'board', icon: '🖊️', label: 'السبورة'},
  {id: 'book', icon: '📖', label: 'الكتاب'},
  {id: 'books', icon: '📚', label: 'الكتب الدراسية'},
  {id: 'points', icon: '⭐', label: 'المشاركة'},
  {id: 'behavior', icon: '⚖️', label: 'السلوك'},
  {id: 'pick', icon: '🎲', label: 'اختيار عشوائي'},
  {id: 'ask', icon: '❓', label: 'سؤال وطالب'},
  {id: 'cheer', icon: '🎉', label: 'التحفيز'},
  {id: 'timer', icon: '⏱️', label: 'المؤقت'},
  {id: 'groups', icon: '👥', label: 'المجموعات'},
  {id: 'notes', icon: '📝', label: 'الملاحظات'},
] as const;
type Tab = typeof TABS[number]['id'];
type Subject = {id: string; name: string};
/** فصول المعلم ومواده في كل فصل، والحصة الجارية إن وُجدت. */
type Setup = {classes: VisibleClass[]; subjects: Record<string, Subject[]>};
type Now = {classId: string; subjectId: string | null} | null;

/** الحصة الجارية الآن من الجدول المعتمد: ليفتح القسم على فصلها ومادتها مباشرة. */
async function currentLesson(userId: string): Promise<Now> {
  try {
    const db = supabase(), now = riyadhClock();
    const [tt, bell] = await Promise.all([fetchTeacherTimetable(db, userId), db.from('school_bell').select('settings').maybeSingle()]);
    const stages = activeStages(normalizeBell(bell.data?.settings));
    const slot = tt.slots.find(s => s.weekday === now.weekday && stagePeriods(stages[stageIndex(stages, tt.classes.get(s.class_id)?.stage)])
      .some(p => p.n === s.period && now.minutes >= toMin(p.start) && now.minutes < toMin(p.end)));
    return slot ? {classId: slot.class_id, subjectId: slot.subject_id} : null;
  } catch { return null; }
}

async function loadSetup(userId: string, schoolId: string, manager: boolean): Promise<Setup> {
  const db = supabase();
  const [classes, mine] = await Promise.all([
    loadVisibleClasses(db, {schoolId, manager, teacherId: userId}),
    db.from('teacher_assignments').select('class_id,subject_id').eq('teacher_id', userId),
  ]);
  const ids = [...new Set((mine.data ?? []).map(a => a.subject_id))];
  const names = ids.length ? await db.from('subjects').select('id,name').in('id', ids).order('name') : {data: []};
  const subjects: Record<string, Subject[]> = {};
  for (const s of names.data ?? []) for (const a of mine.data ?? []) if (a.subject_id === s.id) (subjects[a.class_id] ??= []).push(s);
  return {classes, subjects};
}

const subjectKey = (userId: string, classId: string) => `madar_room_subject_${userId}_${classId}`;
/** مادة الحصة الجارية، ثم آخر مادة اختارها المعلم لهذا الفصل، ثم أول مادة. */
function pickSubject(userId: string, s: Setup, classId: string, now: string | null = null): string | null {
  const list = s.subjects[classId] ?? [], last = localRead<string>(subjectKey(userId, classId));
  return (list.find(x => x.id === now) ?? list.find(x => x.id === last) ?? list[0])?.id ?? null;
}

/** «الإدارة الصفية»: أدوات المعلم داخل الحصة، على فصوله وطلابه فقط. */
export default function ClassroomPage() {
  const {ready, profile, theme: t} = useSchool();
  const girls = profile?.schools?.school_type === 'girls';
  const [userId, setUserId] = useState('');
  const [setup, setSetup] = useState<Setup | null>(null);
  const [classId, setClassId] = useState('');
  const [subject, setSubject] = useState<string | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [tab, setTab] = useState<Tab>('seats');
  const [sheet, setSheet] = useState<Student | null>(null);
  const [cheer, setCheer] = useState<Cheer | null>(null);
  const [pending, setPending] = useState(0);
  const [offline, setOffline] = useState(false);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState('');
  const timer = useLessonTimer();
  // آخر حالة للفصل المفتوح، حتى لا تضيع ضغطات متتابعة قبل إعادة الرسم.
  const latest = useRef<{classId: string; room: Room | null}>({classId: '', room: null});

  const show = useCallback((cid: string, r: Room | null) => { latest.current = {classId: cid, room: r}; setRoom(r); }, []);

  const sync = useCallback(async () => {
    if (!userId) return;
    const r = await flushRoom(supabase(), userId);
    setPending(r.left);
    if (r.missing) setMissing(true);
    if (r.rejected) setError('بعض ما سجّلته لم يُقبل، غالبًا لأن الطالب نُقل من الفصل. أعد فتح الصفحة لترى المحفوظ.');
  }, [userId]);

  // فصول المعلم، والحصة الجارية.
  useEffect(() => {
    if (!ready || !profile) return;
    let alive = true;
    (async () => {
      const uid = await currentUserId(supabase());
      if (!alive) return;
      if (!uid) { setError('انتهت جلسة الدخول. سجّل الدخول من جديد.'); return; }
      setUserId(uid); setPending(pendingRoom(uid));
      const key = `madar_room_setup_${uid}`;
      const open = (s: Setup, now: Now) => {
        setSetup(s);
        const last = localRead<string>(`madar_room_last_${uid}`);
        const first = [now?.classId, last, s.classes[0]?.id].find(id => id && s.classes.some(c => c.id === id)) ?? '';
        setClassId(first);
        setSubject(pickSubject(uid, s, first, now?.classId === first ? now.subjectId : null));
      };
      try {
        if (isOffline()) throw new Error('offline');
        const [s, now] = await Promise.all([loadSetup(uid, profile.school_id, isManager(profile.role)), currentLesson(uid)]);
        if (!alive) return;
        localWrite(key, s); open(s, now);
        if (!s.classes.length) setTab('books');
      } catch {
        if (!alive) return;
        const saved = localRead<Setup>(key);
        if (saved) { open(saved, null); if (!saved.classes.length) setTab('books'); }
        else { setSetup({classes: [], subjects: {}}); setTab('books'); setError('تعذر تحميل الفصول. تأكد من الاتصال ثم أعد فتح الصفحة.'); }
      }
    })();
    return () => { alive = false; };
  }, [ready, profile]);

  // بيانات الفصل المفتوح: النسخة المحفوظة فورًا، ثم نسخة الخادم بعد رفع ما ينتظر.
  const load = useCallback(async () => {
    if (!userId || !classId) return;
    const today = riyadhClock().day;
    if (latest.current.classId !== classId) show(classId, readRoom(userId, classId, today));
    if (isOffline()) { if (!latest.current.room) setError('لا يوجد اتصال، ولم يُفتح هذا الفصل على هذا الجهاز من قبل.'); return; }
    try {
      await sync();
      const before = latest.current.room;
      const r = await loadRoom(supabase(), userId, classId, today);
      if (latest.current.classId !== classId) return;
      setMissing(r.missing);
      // ضغط المعلم شيئًا أثناء التحميل: نبقي ما على الشاشة، وهو محفوظ في الطابور.
      if (latest.current.room !== before) return;
      setError(''); cacheRoom(userId, classId, r.room); show(classId, r.room);
    } catch {
      if (latest.current.classId === classId && !latest.current.room) setError('تعذر تحميل الفصل. تأكد من الاتصال ثم أعد المحاولة.');
    }
  }, [userId, classId, show, sync]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    setOffline(isOffline());
    const on = () => { setOffline(false); load(); };
    const off = () => setOffline(true);
    const visible = () => { if (document.visibilityState === 'visible') load(); };
    window.addEventListener('online', on); window.addEventListener('offline', off);
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.removeEventListener('online', on); window.removeEventListener('offline', off);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [load]);

  /** يطبّق التغيير على الشاشة والجهاز، ثم يرفعه. */
  function commit(op: Parameters<typeof push>[0], change: (r: Room) => Room): boolean {
    const cur = latest.current.room;
    if (!cur) return false;
    if (!push(op)) { setError('ذاكرة الجهاز ممتلئة، فلم يُحفظ آخر تغيير.'); return false; }
    const next = change(rollDay(cur, riyadhClock().day));
    show(classId, next); cacheRoom(userId, classId, next); setPending(pendingRoom(userId));
    sync();
    return true;
  }
  const base = (studentId: string) => ({id: newId(), school_id: profile!.school_id, class_id: classId, teacher_id: userId, student_id: studentId, day: riyadhClock().day});

  function addPoint(studentId: string) {
    const row = {...base(studentId), subject_id: subject, points: 1, created_at: new Date().toISOString()};
    if (commit({key: row.id, userId, table: 'participation_points', row}, r => ({...r, points: [...r.points, {id: row.id, student_id: studentId, subject_id: subject, day: row.day}]})))
      navigator.vibrate?.(30);
  }
  function undoPoint(studentId: string) {
    const last = latest.current.room?.points.filter(p => p.student_id === studentId && p.subject_id === subject && p.day === riyadhClock().day).pop();
    if (last) commit({key: last.id, userId, table: 'participation_points', remove: last.id}, r => ({...r, points: r.points.filter(p => p.id !== last.id)}));
  }
  function addNote(studentId: string, note: string): boolean {
    const row = {...base(studentId), note, created_at: new Date().toISOString()};
    return commit({key: row.id, userId, table: 'classroom_notes', row}, r => ({...r, notes: [row, ...r.notes]}));
  }
  const removeNote = (n: Note) => { commit({key: n.id, userId, table: 'classroom_notes', remove: n.id}, r => ({...r, notes: r.notes.filter(x => x.id !== n.id)})); };
  function saveSeats(s: Seats) {
    commit({key: `seats-${userId}-${classId}`, userId, table: 'classroom_seats', row: {teacher_id: userId, class_id: classId, school_id: profile!.school_id, ...s, updated_at: new Date().toISOString()}}, r => ({...r, seats: s}));
  }

  function openClass(id: string) {
    if (id === classId) return;
    setError(''); setSheet(null); setClassId(id); setSubject(setup ? pickSubject(userId, setup, id) : null);
    localWrite(`madar_room_last_${userId}`, id);
  }

  const short = useMemo(() => shortNames(room?.students ?? []), [room?.students]);
  const seats = useMemo(() => room && fitSeats(room.seats, room.students), [room]);
  const closeCheer = useCallback(() => setCheer(null), []);
  const closeSheet = useCallback(() => setSheet(null), []);

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const subjects = setup?.subjects[classId] ?? [];
  const current = setup?.classes.find(c => c.id === classId);
  const young = stageKey(current?.stage) === 'ابتدائي';
  const today = (id: string) => room?.points.filter(p => p.student_id === id && p.subject_id === subject).length ?? 0;
  const tools: Tools | null = room && {
    t, girls, room, store: `${userId}_${classId}`, short, today,
    total: id => (room.before[pointKey(id, subject)] ?? 0) + today(id),
    addPoint, undoPoint, open: setSheet, celebrate: (title, names) => setCheer({title, names, sound: soundOn()}),
  };
  /** أدوات الفصل المفتوح: تُعرض هنا، وبجانب السبورة أيضًا. */
  function roomTool(id: string, x: Tools) {
    const name = current?.name ?? '';
    if (id === 'seats') return seats && <SeatsTool key={classId} tools={x} seats={seats} onChange={saveSeats}/>;
    if (id === 'points') return <PointsTool tools={x}/>;
    if (id === 'behavior') return <section style={card(t)}><b style={{fontSize: 18}}>السلوك</b>{current?.stage ? <p style={{margin: '6px 0 0', color: MUTED}}>المرحلة: {stageKey(current.stage)}</p> : null}<ClassBehavior key={classId} t={t} schoolId={profile!.school_id} me={userId} canManage={isManager(profile?.role)} students={x.room.students}/></section>;
    if (id === 'pick') return <PickerTool key={classId} tools={x}/>;
    if (id === 'cheer') return <CheerTool key={classId} tools={x} young={young} className={name} school={profile?.schools?.name ?? ''} userId={userId}/>;
    if (id === 'ask') return <AskTool praise={firstPraise(girls, young)} key={`${classId}|${subject}`} tools={x} className={name} subject={subjects.find(s => s.id === subject)?.name ?? ''}/>;
    if (id === 'groups') return <GroupsTool key={classId} tools={x}/>;
    if (id === 'notes') return <NotesTool tools={x} remove={removeNote}/>;
    if (id === 'books') return <TextbooksTool t={t} girls={girls} userId={userId} classes={setup?.classes ?? []} subjects={setup?.subjects ?? {}} classId={classId} subjectName={subjects.find(s => s.id === subject)?.name ?? ''}/>;
    return null;
  }
  return (
    <main style={{maxWidth: tab === 'books' ? 980 : 860, margin: 'auto', padding: '18px 14px 40px'}}>
      <HomeLink role={profile?.role} theme={t}/>
      <div style={{background: t.primary, color: 'white', borderRadius: 22, padding: '16px 18px'}}>
        <h1 style={{margin: 0, fontSize: 25}}>الإدارة الصفية</h1>
        {setup && setup.classes.length > 0 && (
          <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10}}>
            <select aria-label="الفصل" value={classId} onChange={e => openClass(e.target.value)} style={pickStyle}>
              {setup.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {subjects.length > 1 && (
              <select aria-label="المادة" value={subject ?? ''} onChange={e => { setSubject(e.target.value); localWrite(subjectKey(userId, classId), e.target.value); }} style={pickStyle}>
                {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}
          </div>
        )}
      </div>

      {missing && <p role="alert" style={note}>هذا القسم يحتاج تفعيلًا من إدارة النظام مرة واحدة. ما تسجّله الآن يبقى على جهازك، ويُرفع بعد التفعيل.</p>}
      {(offline || (pending > 0 && !missing)) && (
        <p role="status" style={note}>{offline ? 'لا يوجد اتصال الآن. ما تسجّله يُحفظ على جهازك ويُرفع عند عودة الاتصال.' : 'جارٍ الحفظ...'}</p>
      )}
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}

      {!setup && !error && <p>جارٍ تحميل فصولك...</p>}
      {setup?.classes.length === 0 && <p style={{color: MUTED}}>لم تُسند {girls ? 'إليكِ' : 'إليك'} فصول بعد. {profile?.schools?.solo ? 'أضف فصلك من «فصولي وطلابي».' : 'اطلب من إدارة المدرسة إسناد فصولك.'}</p>}

      {(setup || error) && (
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(84px, 1fr))', gap: 7, marginTop: 14}}>
          {TABS.map(x => (
            <button key={x.id} type="button" aria-pressed={tab === x.id} onClick={() => setTab(x.id)} style={{...lightBtn(t, tab === x.id), minHeight: 66, padding: 3, fontSize: 13.5}}>
              <span aria-hidden="true" style={{display: 'block', fontSize: 20}}>{x.icon}</span>
              {x.id === 'timer' && timer.running ? <span style={{direction: 'ltr', display: 'inline-block'}}>{clock(timer.left)}</span> : x.id === 'timer' && timer.done ? 'انتهى الوقت' : x.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'books' && (setup || error) && (
        <TextbooksTool t={t} girls={girls} userId={userId} classes={setup?.classes ?? []} subjects={setup?.subjects ?? {}} classId={classId} subjectName={subjects.find(s => s.id === subject)?.name ?? ''}/>
      )}
      {tab === 'board' && userId && (setup || error) && (
        <BoardTool key={`${classId}|${subject}`} t={t} girls={girls} userId={userId} classId={classId} className={current?.name ?? ''} subject={subjects.find(s => s.id === subject)?.name ?? ''} timer={timer} tools={tools?.room.students.length ? tools : null} render={roomTool}/>
      )}
      {classId && tab === 'timer' && <TimerTool t={t} timer={timer}/>}
      {setup && classId && tab === 'book' && <BookTool key={`${classId}|${subject}`} t={t} girls={girls} userId={userId} className={setup.classes.find(c => c.id === classId)?.name ?? ''} subject={subjects.find(s => s.id === subject)?.name ?? ''}/>}
      {classId && !room && !error && tab !== 'timer' && tab !== 'board' && tab !== 'book' && tab !== 'books' && <p>جارٍ تحميل الفصل...</p>}
      {tools && tab !== 'timer' && tab !== 'board' && tab !== 'book' && tab !== 'books' && (room!.students.length === 0
        ? <section style={card(t)}>لا يوجد {girls ? 'طالبات' : 'طلاب'} في هذا الفصل بعد. {profile?.schools?.solo ? 'أضف الأسماء من «فصولي وطلابي».' : 'تضيف الإدارة الأسماء.'}</section>
        : <>
          {roomTool(tab, tools)}
        </>)}

      <Link href={appHome(profile?.role, profile?.schools?.solo)} style={{display: 'block', marginTop: 22, textAlign: 'center', color: t.primary, fontWeight: 700}}>العودة إلى لوحة التحكم</Link>
      {cheer && <Celebration t={t} cheer={cheer} close={closeCheer}/>}
      {sheet && tools && <StudentSheet key={sheet.id} tools={tools} student={sheet} add={text => addNote(sheet.id, text)} remove={removeNote} close={closeSheet}/>}
    </main>
  );
}

const pickStyle: React.CSSProperties = {flex: '1 1 140px', minWidth: 0, minHeight: 46, padding: '8px 10px', borderRadius: 12, border: 0, background: 'white', color: '#0b2c3d', fontFamily: 'inherit', fontSize: 16, fontWeight: 700};
const note: React.CSSProperties = {margin: '12px 0 0', padding: '10px 14px', borderRadius: 12, background: '#fff4e5', color: '#6b3a00', fontSize: 15, lineHeight: 1.7};
