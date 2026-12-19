'use client';
import {useCallback, useEffect, useRef, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {fetchAll} from '../../lib/fetch-all';
import {todayLocal} from '../../lib/dates';
import type {Theme} from '../../lib/theme';

type Att = {student_id: string; status: 'absent' | 'late' | 'excused' | 'present'; recorded_at: string | null};
type Stu = {id: string; full_name: string; class_id: string};
type Cls = {id: string; name: string};

function beep() {
  try {
    const AC = window.AudioContext ?? (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    const ctx = new AC(), o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 880; g.gain.setValueAtTime(0.2, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.5);
  } catch { /* المتصفح قد يمنع الصوت قبل أول ضغطة */ }
}

/** غياب اليوم في لوحة المدير: يتحدث فورًا كلما رصد معلم غيابًا (Supabase Realtime)، مع تنبيه. */
export function LiveAbsences({theme: t, schoolId}: {theme: Theme; schoolId: string}) {
  const [rows, setRows] = useState<Att[]>([]);
  const [students, setStudents] = useState<Map<string, Stu>>(new Map());
  const [classes, setClasses] = useState<Map<string, string>>(new Map());
  const [live, setLive] = useState(false);
  const [toast, setToast] = useState('');
  const known = useRef<Map<string, Stu>>(new Map());
  const day = todayLocal();

  const load = useCallback(async () => {
    const db = supabase();
    try {
      const a = await fetchAll<Att>((f, e) => db.from('attendance').select('student_id,status,recorded_at').eq('day', day).in('status', ['absent', 'late']).order('student_id').range(f, e));
      setRows(a);
      const missing = [...new Set(a.map(r => r.student_id))].filter(id => !known.current.has(id));
      if (missing.length) {
        const [s, c] = await Promise.all([
          db.from('students').select('id,full_name,class_id').in('id', missing.slice(0, 500)),
          db.from('classes').select('id,name'),
        ]);
        for (const x of (s.data ?? []) as Stu[]) known.current.set(x.id, x);
        setStudents(new Map(known.current));
        setClasses(new Map(((c.data ?? []) as Cls[]).map(x => [x.id, x.name])));
      }
    } catch { /* تبقى آخر بيانات */ }
  }, [day]);

  useEffect(() => {
    load();
    const db = supabase();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const channel = db.channel(`attendance-live-${schoolId}`)
      .on('postgres_changes', {event: '*', schema: 'public', table: 'attendance', filter: `school_id=eq.${schoolId}`}, payload => {
        const r = payload.new as Partial<Att & {day: string}>;
        if (r?.day === day && (r.status === 'absent' || r.status === 'late')) {
          const name = known.current.get(r.student_id ?? '')?.full_name;
          setToast(`${r.status === 'absent' ? 'غياب جديد' : 'تأخر جديد'}${name ? `: ${name}` : ''}`);
          beep();
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('مَدَار', {body: r.status === 'absent' ? 'رُصد غياب جديد' : 'رُصد تأخر جديد'});
        }
        if (timer) clearTimeout(timer);
        timer = setTimeout(load, 800); // تجميع الرصد المتتالي لفصل كامل في تحديث واحد
      })
      .subscribe(status => setLive(status === 'SUBSCRIBED'));
    const poll = setInterval(load, 60_000); // احتياط إن لم يُفعَّل Realtime (ملف 027)
    return () => { if (timer) clearTimeout(timer); clearInterval(poll); db.removeChannel(channel); };
  }, [load, schoolId, day]);

  const absent = rows.filter(r => r.status === 'absent');
  const late = rows.filter(r => r.status === 'late');
  const byClass = new Map<string, string[]>();
  for (const r of absent) {
    const s = students.get(r.student_id); if (!s) continue;
    const k = classes.get(s.class_id) ?? '—';
    byClass.set(k, [...(byClass.get(k) ?? []), s.full_name]);
  }

  return (
    <section style={{marginTop: 16, padding: 16, background: 'white', borderRadius: 14, border: `1.5px solid ${t.accent}`}}>
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap'}}>
        <h2 style={{margin: 0, fontSize: 18, color: t.primary}}>غياب اليوم</h2>
        <small style={{color: live ? '#1d6f6b' : '#4a6072', fontWeight: 700}}>{live ? '● مباشر' : 'يتحدث كل دقيقة'}</small>
      </div>
      {toast && (
        <div role="status" style={{marginTop: 10, padding: '8px 12px', borderRadius: 10, background: '#fff6e0', border: '1px solid #c98a1b', display: 'flex', justifyContent: 'space-between', gap: 8}}>
          <b>🔔 {toast}</b>
          <button type="button" onClick={() => setToast('')} style={{border: 0, background: 'none', cursor: 'pointer', fontFamily: 'inherit'}}>إخفاء</button>
        </div>
      )}
      <p style={{margin: '10px 0'}}>غائب: <b>{absent.length}</b> — متأخر: <b>{late.length}</b></p>
      {byClass.size > 0 && (
        <div style={{display: 'grid', gap: 6}}>
          {[...byClass].sort((a, b) => a[0].localeCompare(b[0], 'ar')).map(([c, names]) => (
            <div key={c}><b>{c}</b> ({names.length}): <small>{names.join('، ')}</small></div>
          ))}
        </div>
      )}
      <Link href="/principal/followup" style={{display: 'inline-block', marginTop: 10, color: t.primary, fontWeight: 700}}>التفاصيل والتقارير ←</Link>
    </section>
  );
}
