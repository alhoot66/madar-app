'use client';
// تحميل بيانات قسم الاختبارات دفعة واحدة، ودوال مشتركة بين التبويبات.
import {useCallback, useEffect, useMemo, useState} from 'react';
import {supabase} from '../../../lib/supabase';
import {fetchAll} from '../../../lib/fetch-all';
import {gradeOf, sortGrades} from '../../../lib/exams';
import {normalize} from '../../../lib/names';

export type Term = {id: string; title: string; start_seat: number; invigilators_per_room: number};
export type Session = {id: string; term_id: string; day: string; slot: number; grade: string; subject_id: string | null; subject_name: string; start_time: string | null; end_time: string | null};
export type Room = {id: string; term_id: string; number: number; place: string | null; capacity: number};
export type SeatRow = {id: string; room_id: string; student_id: string; seat_no: number};
export type Invig = {id: string; day: string; slot: number; room_id: string; teacher_id: string};
export type Absence = {id: string; session_id: string; student_id: string; reason: string | null; excused: boolean; makeup_day: string | null; makeup_done: boolean};
export type Student = {id: string; full_name: string; class_id: string; grade: string; class_name: string; guardian_phone?: string | null};
export type Member = {user_id: string; full_name: string; role: string; active: boolean};
type Cls = {id: string; name: string; stage: string | null};
type Asg = {teacher_id: string; class_id: string; subject_id: string};

export type ExamData = ReturnType<typeof useExamData>;

export function useExamData(schoolId: string) {
  const [terms, setTerms] = useState<Term[]>([]);
  const [termId, setTermId] = useState('');
  const [sessions, setSessions] = useState<Session[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [seats, setSeats] = useState<SeatRow[]>([]);
  const [invig, setInvig] = useState<Invig[]>([]);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [classes, setClasses] = useState<Cls[]>([]);
  const [rawStudents, setRawStudents] = useState<{id: string; full_name: string; class_id: string; guardian_phone?: string | null}[]>([]);
  const [subjects, setSubjects] = useState<{id: string; name: string}[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [assignments, setAssignments] = useState<Asg[]>([]);
  const [eduOffice, setEduOffice] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);

  // البيانات الثابتة للمدرسة
  useEffect(() => {
    const db = supabase();
    (async () => {
      try {
        const loadStudents = async () => {
          try {
            return await fetchAll<{id: string; full_name: string; class_id: string; guardian_phone?: string | null}>((f, e) => db.from('students').select('id,full_name,class_id,guardian_phone').order('full_name').range(f, e));
          } catch {
            return await fetchAll<{id: string; full_name: string; class_id: string; guardian_phone?: string | null}>((f, e) => db.from('students').select('id,full_name,class_id').order('full_name').range(f, e));
          }
        };
        const [c, s, sub, m, a, t, sc] = await Promise.all([
          fetchAll<Cls>((f, e) => db.from('classes').select('id,name,stage').order('name').range(f, e)),
          loadStudents(),
          fetchAll<{id: string; name: string}>((f, e) => db.from('subjects').select('id,name').order('name').range(f, e)),
          fetchAll<Member>((f, e) => db.from('profiles').select('user_id,full_name,role,active').order('full_name').range(f, e)),
          fetchAll<Asg>((f, e) => db.from('teacher_assignments').select('teacher_id,class_id,subject_id').order('id').range(f, e)),
          fetchAll<Term>((f, e) => db.from('exam_terms').select('id,title,start_seat,invigilators_per_room').order('created_at', {ascending: false}).range(f, e)),
          db.from('schools').select('edu_office').eq('id', schoolId).maybeSingle(),
        ]);
        setClasses(c); setRawStudents(s); setSubjects(sub); setMembers(m); setAssignments(a); setTerms(t);
        setEduOffice((sc.data as {edu_office?: string | null} | null)?.edu_office ?? null);
        setTermId(id => id || t[0]?.id || '');
      } catch {
        setError('تعذر تحميل قسم الاختبارات. تأكد من تنفيذ ملف 042_exams.sql ثم 065_exam_rls_and_seats.sql في Supabase (موجودان في ملف SQL الشامل).');
      }
      setLoaded(true);
    })();
  }, [schoolId]);

  const loadTerm = useCallback(async () => {
    if (!termId) { setSessions([]); setRooms([]); setSeats([]); setInvig([]); setAbsences([]); return; }
    const db = supabase();
    try {
      const [se, r, st, iv] = await Promise.all([
        fetchAll<Session>((f, e) => db.from('exam_sessions').select('id,term_id,day,slot,grade,subject_id,subject_name,start_time,end_time').eq('term_id', termId).order('day').range(f, e)),
        fetchAll<Room>((f, e) => db.from('exam_rooms').select('id,term_id,number,place,capacity').eq('term_id', termId).order('number').range(f, e)),
        fetchAll<SeatRow>((f, e) => db.from('exam_seats').select('id,room_id,student_id,seat_no').eq('term_id', termId).order('seat_no').range(f, e)),
        fetchAll<Invig>((f, e) => db.from('exam_invigilators').select('id,day,slot,room_id,teacher_id').eq('term_id', termId).order('day').range(f, e)),
      ]);
      const ids = se.map(x => x.id);
      const ab = ids.length === 0 ? [] : await fetchAll<Absence>((f, e) => db.from('exam_absences').select('id,session_id,student_id,reason,excused,makeup_day,makeup_done').in('session_id', ids).order('created_at').range(f, e));
      setSessions(se); setRooms(r); setSeats(st); setInvig(iv); setAbsences(ab);
    } catch (e) {
      setError(`تعذر تحميل بيانات الاختبارات: ${(e as Error).message}`);
    }
  }, [termId]);
  useEffect(() => { loadTerm(); }, [loadTerm]);

  const reloadTerms = useCallback(async (select?: string) => {
    const {data} = await supabase().from('exam_terms').select('id,title,start_seat,invigilators_per_room').order('created_at', {ascending: false});
    setTerms((data as Term[] | null) ?? []);
    if (select !== undefined) setTermId(select);
  }, []);

  const className = useMemo(() => new Map(classes.map(c => [c.id, c.name])), [classes]);
  const students: Student[] = useMemo(() => rawStudents.map(s => {
    const cn = className.get(s.class_id) ?? '';
    return {...s, class_name: cn, grade: gradeOf(cn)};
  }), [rawStudents, className]);
  const grades = useMemo(() => sortGrades(classes.map(c => gradeOf(c.name))), [classes]);
  const teachers = useMemo(() => members.filter(m => m.role === 'teacher' && m.active), [members]);
  const memberName = useMemo(() => new Map(members.map(m => [m.user_id, m.full_name])), [members]);
  const studentById = useMemo(() => new Map(students.map(s => [s.id, s])), [students]);
  const roomById = useMemo(() => new Map(rooms.map(r => [r.id, r])), [rooms]);
  const seatByStudent = useMemo(() => new Map(seats.map(s => [s.student_id, s])), [seats]);
  const term = terms.find(t => t.id === termId) ?? null;

  /** معلمو مادة الاختبار في فترة معيّنة (يُفرَّغون من الملاحظة). */
  const subjectTeachers = useCallback((day: string, slot: number): Set<string> => {
    const out = new Set<string>();
    const subjByName = new Map(subjects.map(s => [normalize(s.name), s.id]));
    for (const se of sessions.filter(x => x.day === day && x.slot === slot)) {
      const sid = se.subject_id ?? subjByName.get(normalize(se.subject_name));
      if (!sid) continue;
      for (const a of assignments) if (a.subject_id === sid && gradeOf(className.get(a.class_id) ?? '') === se.grade) out.add(a.teacher_id);
    }
    return out;
  }, [sessions, subjects, assignments, className]);

  /** الفترات (يوم + فترة) في الجدول مرتبة. */
  const slots = useMemo(() => {
    const m = new Map<string, {day: string; slot: number}>();
    for (const s of sessions) m.set(`${s.day}|${s.slot}`, {day: s.day, slot: s.slot});
    return [...m.values()].sort((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot);
  }, [sessions]);

  /** اللجان التي فيها طلاب لهم اختبار في هذه الفترة. */
  const roomsAt = useCallback((day: string, slot: number): Room[] => {
    const gs = new Set(sessions.filter(x => x.day === day && x.slot === slot).map(x => x.grade));
    const used = new Set(seats.filter(s => gs.has(studentById.get(s.student_id)?.grade ?? '')).map(s => s.room_id));
    return rooms.filter(r => used.has(r.id));
  }, [sessions, seats, rooms, studentById]);

  /** وقت الفترة: أبكر بداية وآخر نهاية بين اختباراتها. */
  const slotTime = useCallback((day: string, slot: number) => {
    const list = sessions.filter(x => x.day === day && x.slot === slot);
    const st = list.map(x => x.start_time).filter(Boolean).sort()[0];
    const en = list.map(x => x.end_time).filter(Boolean).sort().reverse()[0];
    return st ? `${st}${en ? ` - ${en}` : ''}` : '';
  }, [sessions]);

  return {
    loaded, error, setError, terms, term, termId, setTermId, reloadTerms, loadTerm,
    sessions, rooms, seats, invig, absences, students, grades, subjects, teachers, memberName,
    studentById, roomById, seatByStudent, subjectTeachers, slots, roomsAt, slotTime, eduOffice, schoolId,
  };
}
