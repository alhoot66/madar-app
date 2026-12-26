'use client';
// «ملاحظتي في الاختبارات»: المعلم يرى لجانه وأوقات ملاحظته، وأيام تفريغه (اختبار مادته).
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {fetchAll} from '../../lib/fetch-all';
import {useSchool} from '../../lib/useSchool';
import {formatDay, todayLocal} from '../../lib/dates';
import {SLOT_NAMES} from '../../lib/exams';
import {HomeLink} from '../_components/HomeLink';
import {appHome} from '../../lib/roles';

type Inv = {id: string; term_id: string; day: string; slot: number; room_id: string};
type Room = {id: string; number: number; place: string | null};
type Sess = {term_id: string; day: string; slot: number; grade: string; subject_name: string; start_time: string | null; end_time: string | null};
type Term = {id: string; title: string};

export default function MyExams() {
  const {ready, profile, theme: t} = useSchool();
  const [inv, setInv] = useState<Inv[]>([]);
  const [rooms, setRooms] = useState<Map<string, Room>>(new Map());
  const [sessions, setSessions] = useState<Sess[]>([]);
  const [terms, setTerms] = useState<Map<string, string>>(new Map());
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const girls = profile?.schools?.school_type === 'girls';

  useEffect(() => {
    if (!ready) return;
    (async () => {
      const db = supabase();
      const {data: {user}} = await db.auth.getUser();
      if (!user) return;
      try {
        const mine = await fetchAll<Inv>((f, e) => db.from('exam_invigilators').select('id,term_id,day,slot,room_id').eq('teacher_id', user.id).gte('day', todayLocal()).order('day').range(f, e));
        const termIds = [...new Set(mine.map(x => x.term_id))];
        if (termIds.length) {
          const [r, s, tm] = await Promise.all([
            fetchAll<Room>((f, e) => db.from('exam_rooms').select('id,number,place').in('term_id', termIds).order('number').range(f, e)),
            fetchAll<Sess>((f, e) => db.from('exam_sessions').select('term_id,day,slot,grade,subject_name,start_time,end_time').in('term_id', termIds).order('day').range(f, e)),
            fetchAll<Term>((f, e) => db.from('exam_terms').select('id,title').in('id', termIds).order('id').range(f, e)),
          ]);
          setRooms(new Map(r.map(x => [x.id, x]))); setSessions(s); setTerms(new Map(tm.map(x => [x.id, x.title])));
        }
        setInv(mine.sort((a, b) => a.day.localeCompare(b.day) || a.slot - b.slot));
      } catch { setError('قسم الاختبارات غير مفعّل بعد في مدرستك.'); }
      setLoaded(true);
    })();
  }, [ready]);

  if (!ready) return <main style={{padding: 28}}>جارٍ التحميل...</main>;
  const time = (x: Inv) => {
    const l = sessions.filter(s => s.term_id === x.term_id && s.day === x.day && s.slot === x.slot);
    const st = l.map(s => s.start_time).filter(Boolean).sort()[0];
    const en = l.map(s => s.end_time).filter(Boolean).sort().reverse()[0];
    return {time: st ? `${st}${en ? ` - ${en}` : ''}` : '', subjects: l.map(s => `${s.grade}: ${s.subject_name}`).join(' — ')};
  };
  return (
    <main style={{maxWidth: 620, margin: 'auto', padding: 20}}>
      <HomeLink role={profile?.role} theme={t}/>
      <div style={{background: t.primary, color: 'white', borderRadius: 24, padding: '20px 22px'}}>
        <h1 style={{margin: 0, fontSize: 24}}>ملاحظتي في الاختبارات</h1>
        <p style={{margin: '6px 0 0'}}>{profile?.schools?.name}</p>
      </div>
      {error && <p role="alert" style={{color: '#a12222'}}>{error}</p>}
      <div style={{display: 'grid', gap: 10, marginTop: 18}}>
        {loaded && !error && inv.length === 0 && <p style={{color: '#4a6072', margin: 0}}>لا توجد ملاحظة مسندة {girls ? 'إليكِ' : 'إليك'} في الأيام القادمة.</p>}
        {inv.map(x => {
          const r = rooms.get(x.room_id);
          const {time: tm, subjects} = time(x);
          const today = x.day === todayLocal();
          return (
            <div key={x.id} style={{background: 'white', borderRadius: 14, padding: 14, border: today ? `2px solid ${t.primary}` : '2px solid transparent'}}>
              <div style={{display: 'flex', justifyContent: 'space-between', gap: 8}}>
                <b>{formatDay(x.day)}{today ? ' (اليوم)' : ''}</b>
                <b style={{color: t.primary}}>لجنة {r?.number ?? '؟'}</b>
              </div>
              <div>{SLOT_NAMES[x.slot - 1]} {tm && <span>— {tm}</span>}{r?.place ? <span> — {r.place}</span> : null}</div>
              <small style={{color: '#4a6072'}}>{subjects}{terms.get(x.term_id) ? ` · ${terms.get(x.term_id)}` : ''}</small>
            </div>
          );
        })}
      </div>
      <p style={{marginTop: 20}}><Link href={appHome(profile?.role, profile?.schools?.solo)} style={{color: t.primary, fontWeight: 700}}>العودة إلى لوحة التحكم</Link></p>
    </main>
  );
}
