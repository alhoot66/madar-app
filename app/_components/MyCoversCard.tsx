'use client';
import {useEffect, useState} from 'react';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {useSchool} from '../../lib/useSchool';
import {loadMyCovers} from '../../lib/my-classes';
import {riyadhClock} from '../../lib/riyadh';
import {periodName} from '../../lib/bell';
import type {Theme} from '../../lib/theme';

type Row = {period: number; class_name: string; absent_name: string | null; class_id?: string};

/** حصص الانتظار المكلَّف بها المعلم اليوم، مع زر رصد الغياب. لا تظهر إن لم يُكلَّف. */
export function MyCoversCard({theme: t}: {theme: Theme}) {
  const {ready} = useSchool();
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const load = async () => {
      const db = supabase();
      const {data: {session}} = await db.auth.getSession();
      if (!session) return;
      const [names, mine] = await Promise.all([
        db.rpc('my_cover_lessons', {p_day: riyadhClock().day}),
        loadMyCovers(db, session.user.id),
      ]);
      if (alive && !names.error) setRows(((names.data ?? []) as Row[]).map(r => ({...r, class_id: mine.find(m => m.period === r.period)?.class_id})));
    };
    const run = () => { load().catch(() => {}); };
    run();
    // التكليف يأتي أثناء الدوام: نحدّث عند العودة إلى الصفحة.
    const back = () => { if (document.visibilityState === 'visible') run(); };
    document.addEventListener('visibilitychange', back);
    return () => { alive = false; document.removeEventListener('visibilitychange', back); };
  }, [ready]);
  if (!rows.length) return null;
  return (
    <section style={{marginTop: 16, background: 'white', borderRadius: 18, padding: 16, border: '2px solid #c98a1b'}}>
      <b>حصص الانتظار اليوم</b>
      {rows.map(r => (
        <div key={r.period} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 10}}>
          <span>الحصة {periodName(r.period)} — {r.class_name}{r.absent_name ? ` (بدل ${r.absent_name})` : ''}</span>
          {r.class_id && <Link href={`/classes/attendance?id=${encodeURIComponent(r.class_id)}&period=${r.period}`} style={{display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 16px', borderRadius: 12, background: t.primary, color: 'white', fontWeight: 700, textDecoration: 'none'}}>تحضير</Link>}
        </div>
      ))}
    </section>
  );
}
